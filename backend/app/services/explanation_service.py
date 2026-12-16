from __future__ import annotations

import json
from functools import lru_cache
from typing import Any

import numpy as np
import shap

from app.services.prediction_service import (
    MODEL_LABELS,
    load_model_bundle,
    resolve_model_key,
    validate_prediction_payload,
)
from app.services.preprocessing import (
    CATEGORICAL_FEATURES,
    MODEL_FEATURES,
    MODELS_DIR,
    NUMERICAL_FEATURES,
)
from app.utils.schemas import ExplainRequest

GLOBAL_IMPORTANCE_PATH = MODELS_DIR / "global_importance.json"

FEATURE_DISPLAY_NAMES: dict[str, str] = {
    "age": "Age",
    "workclass": "Workclass",
    "education": "Education",
    "marital_status": "Marital Status",
    "occupation": "Occupation",
    "relationship": "Relationship",
    "race": "Race",
    "sex": "Sex",
    "capital_gain": "Capital Gain",
    "capital_loss": "Capital Loss",
    "hours_per_week": "Hours / Week",
    "native_country": "Native Country",
}

SENSITIVE_ATTRIBUTES = {"sex", "race"}


def map_transformed_name_to_original(transformed_name: str) -> str:
    """Map ColumnTransformer output feature names (num__age, cat__sex_Male) back to raw feature names."""
    if transformed_name.startswith("num__"):
        raw = transformed_name[len("num__") :]
        if raw in NUMERICAL_FEATURES:
            return raw
    if transformed_name.startswith("cat__"):
        rest = transformed_name[len("cat__") :]
        # Match longest feature prefix first to avoid partial ambiguity
        for feat in sorted(CATEGORICAL_FEATURES, key=len, reverse=True):
            if rest.startswith(f"{feat}_"):
                return feat
    return transformed_name


def extract_positive_class_shap(
    explainer: Any,
    transformed_X: np.ndarray,
    model_key: str,
) -> tuple[np.ndarray, float]:
    """Extract (n_samples, n_features) SHAP values and scalar base value for class 1 (>50K)."""
    shap_vals = explainer.shap_values(transformed_X)
    expected = explainer.expected_value

    if isinstance(shap_vals, list):
        arr = np.asarray(shap_vals[1] if len(shap_vals) > 1 else shap_vals[0])
        base = float(expected[1] if isinstance(expected, (list, np.ndarray)) and len(expected) > 1 else np.asarray(expected).item())
        return arr, base

    arr = np.asarray(shap_vals)
    if arr.ndim == 3 and arr.shape[-1] >= 2:
        arr = arr[:, :, 1]
        base_arr = np.asarray(expected)
        base = float(base_arr[1] if base_arr.size > 1 else base_arr.item())
        return arr, base

    if model_key == "logistic_regression":
        base = float(np.asarray(expected).item())
        return arr, base

    base = float(np.asarray(expected).reshape(-1)[-1])
    return arr, base


def build_shap_explainer(model_key: str, pipeline: Any, background_transformed: np.ndarray | None) -> Any:
    classifier = pipeline.named_steps["classifier"]
    if model_key == "logistic_regression":
        if background_transformed is None:
            raise ValueError("SHAP background matrix required for LinearExplainer.")
        return shap.LinearExplainer(classifier, background_transformed)
    return shap.TreeExplainer(classifier)


@lru_cache(maxsize=1)
def get_global_importance() -> dict[str, Any]:
    """Load persisted global SHAP & permutation importance computed on held-out test set."""
    if not GLOBAL_IMPORTANCE_PATH.exists():
        raise FileNotFoundError(
            "Global importance report not found. Run model training first."
        )
    with GLOBAL_IMPORTANCE_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def clear_explanation_cache() -> None:
    get_global_importance.cache_clear()
    _get_explainer.cache_clear()


@lru_cache(maxsize=4)
def _get_explainer(model_key: str) -> Any:
    bundle = load_model_bundle()
    pipeline = bundle["pipelines"][model_key]
    background = bundle["background"]
    return build_shap_explainer(model_key, pipeline, background)


def explain_single_prediction(payload: ExplainRequest) -> dict[str, Any]:
    """Compute local SHAP attributions aggregated to the 12 original input features."""
    bundle = load_model_bundle()
    model_key = resolve_model_key(payload.model_name)
    pipeline = bundle["pipelines"][model_key]
    calibrated = bundle["calibrated_models"][model_key]

    input_df = validate_prediction_payload(payload)
    preprocessor = pipeline.named_steps["preprocessor"]
    transformed_X = preprocessor.transform(input_df)
    if hasattr(transformed_X, "toarray"):
        transformed_X = transformed_X.toarray()

    feature_names_out = list(preprocessor.get_feature_names_out())
    explainer = _get_explainer(model_key)
    shap_row, base_value = extract_positive_class_shap(explainer, transformed_X, model_key)
    shap_vec = shap_row[0]

    # Aggregate one-hot SHAP contributions back to the 12 original user-supplied features
    aggregated: dict[str, float] = {feat: 0.0 for feat in MODEL_FEATURES}
    for fname, val in zip(feature_names_out, shap_vec):
        orig = map_transformed_name_to_original(fname)
        if orig in aggregated:
            aggregated[orig] += float(val)

    input_values = payload.model_dump()
    contributions: list[dict[str, Any]] = []
    for feat in MODEL_FEATURES:
        shap_val = round(aggregated[feat], 5)
        contributions.append(
            {
                "feature": feat,
                "label": FEATURE_DISPLAY_NAMES.get(feat, feat),
                "value": input_values[feat],
                "shap_value": shap_val,
                "abs_shap": round(abs(shap_val), 5),
                "direction": "positive" if shap_val > 0 else ("negative" if shap_val < 0 else "neutral"),
                "is_sensitive": feat in SENSITIVE_ATTRIBUTES,
            }
        )

    contributions.sort(key=lambda c: c["abs_shap"], reverse=True)
    top_contributions = contributions[: payload.top_k]

    positive_drivers = [c for c in contributions if c["shap_value"] > 0.0005][:4]
    negative_drivers = [c for c in contributions if c["shap_value"] < -0.0005][:4]

    prob_gt_50k = float(calibrated.predict_proba(input_df)[0][1])
    predicted_label = ">50K" if prob_gt_50k >= 0.5 else "<=50K"

    pos_phrase = ", ".join(
        f"{c['label']} ({c['value']}, +{c['shap_value']:.3f})" for c in positive_drivers[:3]
    ) or "no major positive drivers"
    neg_phrase = ", ".join(
        f"{c['label']} ({c['value']}, {c['shap_value']:.3f})" for c in negative_drivers[:3]
    ) or "no major negative drivers"

    nl_summary = (
        f"Using {MODEL_LABELS[model_key]} (SHAP {'LinearExplainer' if model_key == 'logistic_regression' else 'TreeExplainer'}), "
        f"the predicted class is {predicted_label} with calibrated P(>50K) = {prob_gt_50k:.1%}. "
        f"Factors increasing the predicted probability of >50K: {pos_phrase}. "
        f"Factors decreasing it (pushing toward <=50K): {neg_phrase}. "
        f"These attributions measure statistical associations inside the trained model and do not prove causation."
    )

    sensitive_notes = [
        f"{c['label']}={c['value']}"
        for c in contributions
        if c["is_sensitive"] and c["abs_shap"] > 0.005
    ]
    ethical_note = (
        "Sensitive attributes (sex, race) reflect historical 1994 census correlations and must "
        "never be treated as legitimate justification for judging individual worth or eligibility."
    )
    if sensitive_notes:
        ethical_note += f" Note: {', '.join(sensitive_notes)} showed nonzero statistical weight in historical patterns."

    return {
        "model_key": model_key,
        "model_name": MODEL_LABELS[model_key],
        "method": "SHAP LinearExplainer" if model_key == "logistic_regression" else "SHAP TreeExplainer",
        "predicted_income": predicted_label,
        "probability_gt_50k": round(prob_gt_50k, 4),
        "base_value": round(base_value, 5),
        "contributions": top_contributions,
        "all_contributions": contributions,
        "positive_influences": positive_drivers,
        "negative_influences": negative_drivers,
        "natural_language_explanation": nl_summary,
        "ethical_note": ethical_note,
    }
