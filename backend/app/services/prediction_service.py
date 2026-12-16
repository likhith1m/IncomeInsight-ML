from __future__ import annotations

import json
import math
from functools import lru_cache
from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.services.data_service import compute_dataset_analytics
from app.services.preprocessing import MODEL_FEATURES, MODELS_DIR
from app.utils.schemas import PredictionInput

METRICS_SUMMARY_PATH = MODELS_DIR / "metrics_summary.json"
SHAP_BACKGROUND_PATH = MODELS_DIR / "shap_background.joblib"

UNCERTAINTY_LOW = 0.35
UNCERTAINTY_HIGH = 0.65

MODEL_LABELS: dict[str, str] = {
    "logistic_regression": "Logistic Regression",
    "decision_tree": "Decision Tree Classifier",
    "random_forest": "Random Forest Classifier",
}


@lru_cache(maxsize=1)
def load_model_bundle() -> dict[str, Any]:
    """Load persisted pipelines, calibrated models, and metrics metadata once."""
    if not METRICS_SUMMARY_PATH.exists():
        raise FileNotFoundError(
            "Model artifacts not found. Run backend/train.py to train and persist models."
        )

    with METRICS_SUMMARY_PATH.open("r", encoding="utf-8") as f:
        summary = json.load(f)

    pipelines: dict[str, Any] = {}
    calibrated_models: dict[str, Any] = {}
    for key in MODEL_LABELS:
        pipe_path = MODELS_DIR / f"{key}_pipeline.joblib"
        cal_path = MODELS_DIR / f"{key}_calibrated.joblib"
        if not pipe_path.exists() or not cal_path.exists():
            raise FileNotFoundError(f"Missing saved artifacts for model '{key}'.")
        pipelines[key] = joblib.load(pipe_path)
        calibrated_models[key] = joblib.load(cal_path)

    background = joblib.load(SHAP_BACKGROUND_PATH) if SHAP_BACKGROUND_PATH.exists() else None

    return {
        "summary": summary,
        "pipelines": pipelines,
        "calibrated_models": calibrated_models,
        "background": background,
    }


def clear_model_cache() -> None:
    load_model_bundle.cache_clear()


def resolve_model_key(requested: str) -> str:
    bundle = load_model_bundle()
    if requested == "best":
        return str(bundle["summary"]["best_model"])
    if requested not in MODEL_LABELS:
        raise ValueError(f"Unsupported model '{requested}'.")
    return requested


def validate_prediction_payload(payload: PredictionInput) -> pd.DataFrame:
    """Validate incoming categorical values against dataset schema and build a 1-row DataFrame."""
    schema = compute_dataset_analytics()["overview"]["feature_schema"]
    allowed_cats: dict[str, list[str]] = schema["categories"]

    data = payload.model_dump()
    errors: list[str] = []

    for col, allowed in allowed_cats.items():
        val = data[col]
        if val not in allowed and val != "Unknown":
            # Case-insensitive fallback match to normalize minor casing differences
            match = next((a for a in allowed if a.lower() == val.lower()), None)
            if match is not None:
                data[col] = match
            else:
                errors.append(
                    f"Invalid value '{val}' for '{col}'. Allowed values include: {', '.join(allowed[:8])}"
                    + ("..." if len(allowed) > 8 else "")
                )

    if errors:
        raise ValueError(" | ".join(errors))

    row = {feat: [data[feat]] for feat in MODEL_FEATURES}
    return pd.DataFrame(row)


def _binary_entropy(p: float) -> float:
    p_clamped = min(max(p, 1e-6), 1.0 - 1e-6)
    return float(
        -(p_clamped * math.log2(p_clamped) + (1.0 - p_clamped) * math.log2(1.0 - p_clamped))
    )


def predict_income(payload: PredictionInput) -> dict[str, Any]:
    """Run validated input through saved preprocessing, classifier, and calibration layer."""
    bundle = load_model_bundle()
    model_key = resolve_model_key(payload.model_name)

    input_df = validate_prediction_payload(payload)
    calibrated_model = bundle["calibrated_models"][model_key]
    raw_pipeline = bundle["pipelines"][model_key]
    model_metrics = bundle["summary"]["models"][model_key]

    cal_probs = calibrated_model.predict_proba(input_df)[0]
    raw_probs = raw_pipeline.predict_proba(input_df)[0]

    prob_gt_50k = float(cal_probs[1])
    prob_lte_50k = float(cal_probs[0])
    predicted_label = ">50K" if prob_gt_50k >= 0.5 else "<=50K"

    is_uncertain = UNCERTAINTY_LOW <= prob_gt_50k <= UNCERTAINTY_HIGH
    entropy = round(_binary_entropy(prob_gt_50k), 4)

    cal_info = model_metrics["calibration"]
    ece = float(cal_info["calibrated_ece"])
    brier = float(cal_info["calibrated_brier"])
    is_well_calibrated = ece <= 0.05

    if is_uncertain:
        uncertainty_reason = (
            f"Calibrated probability ({prob_gt_50k:.1%}) falls within the "
            f"[{UNCERTAINTY_LOW:.0%}, {UNCERTAINTY_HIGH:.0%}] uncertainty band "
            f"(binary entropy {entropy:.2f}); flagged for human review."
        )
    else:
        uncertainty_reason = (
            f"Calibrated probability ({prob_gt_50k:.1%}) lies outside the "
            f"[{UNCERTAINTY_LOW:.0%}, {UNCERTAINTY_HIGH:.0%}] borderline zone "
            f"(binary entropy {entropy:.2f})."
        )

    return {
        "model_key": model_key,
        "model_name": MODEL_LABELS[model_key],
        "predicted_income": predicted_label,
        "probability_gt_50k": round(prob_gt_50k, 4),
        "probability_lte_50k": round(prob_lte_50k, 4),
        "raw_probability_gt_50k": round(float(raw_probs[1]), 4),
        "calibration": {
            "method": cal_info["method"],
            "brier_score": brier,
            "raw_brier_score": float(cal_info["raw_brier"]),
            "ece": ece,
            "raw_ece": float(cal_info["raw_ece"]),
            "is_well_calibrated": is_well_calibrated,
            "note": (
                "Probabilities are calibrated on a held-out training fold and checked "
                "against held-out test Brier score and Expected Calibration Error (ECE)."
            ),
        },
        "uncertainty": {
            "is_uncertain": is_uncertain,
            "requires_human_review": is_uncertain,
            "decision_band": [UNCERTAINTY_LOW, UNCERTAINTY_HIGH],
            "entropy": entropy,
            "reason": uncertainty_reason,
        },
        "input_summary": payload.model_dump(exclude={"model_name"}),
        "disclaimer": (
            "This output is a statistical estimate learned from historical 1994 US Census "
            "patterns, not a guaranteed outcome or measure of individual capability."
        ),
    }
