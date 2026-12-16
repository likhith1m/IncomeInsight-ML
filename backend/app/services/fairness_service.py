from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import confusion_matrix

from app.services.preprocessing import MODELS_DIR

FAIRNESS_REPORT_PATH = MODELS_DIR / "fairness_report.json"

FAIRNESS_LIMITATIONS: list[str] = [
    "Removing sensitive attributes (sex, race) does not guarantee fairness because correlated proxy features such as relationship ('Husband'/'Wife'), marital_status, occupation, and hours_per_week encode demographic patterns.",
    "The UCI Adult dataset reflects 1994 US Census labor and household structures; historical wage and occupation disparities are embedded in the ground-truth labels.",
    "Fairness metrics such as demographic parity and equal opportunity can mathematically conflict when base rates differ across groups.",
    "Group-level disparities should be interpreted as diagnostic signals requiring domain and policy review, never as justification to alter individual predictions by race or sex.",
]


def _safe_rate(num: int, den: int) -> float:
    return round(float(num / den), 4) if den > 0 else 0.0


def evaluate_group_fairness(
    X_test: pd.DataFrame,
    y_true: np.ndarray,
    y_pred: np.ndarray,
    sensitive_col: str,
) -> dict[str, Any]:
    """Compute group-level performance and fairness disparity metrics on X_test."""
    groups_series = X_test[sensitive_col].fillna("Unknown").astype(str).values
    unique_groups = sorted(set(groups_series.tolist()))

    group_metrics: list[dict[str, Any]] = []
    for grp in unique_groups:
        mask = groups_series == grp
        yt = y_true[mask]
        yp = y_pred[mask]
        count = int(mask.sum())
        if count == 0:
            continue

        tn, fp, fn, tp = confusion_matrix(yt, yp, labels=[0, 1]).ravel()
        actual_pos_rate = _safe_rate(int(tp + fn), count)
        selection_rate = _safe_rate(int(tp + fp), count)
        tpr = _safe_rate(int(tp), int(tp + fn))
        fpr = _safe_rate(int(fp), int(fp + tn))
        fnr = _safe_rate(int(fn), int(tp + fn))
        precision = _safe_rate(int(tp), int(tp + fp))
        accuracy = _safe_rate(int(tp + tn), count)

        group_metrics.append(
            {
                "group": grp,
                "count": count,
                "actual_gt_50k_rate": actual_pos_rate,
                "selection_rate": selection_rate,
                "true_positive_rate": tpr,
                "false_positive_rate": fpr,
                "false_negative_rate": fnr,
                "precision": precision,
                "recall": tpr,
                "accuracy": accuracy,
            }
        )

    # Sort largest group first for clear display
    group_metrics.sort(key=lambda g: g["count"], reverse=True)

    # Compute disparities across groups with >= 25 test records for statistical stability
    stable_groups = [g for g in group_metrics if g["count"] >= 25] or group_metrics
    sel_rates = [g["selection_rate"] for g in stable_groups]
    tprs = [g["true_positive_rate"] for g in stable_groups]
    fprs = [g["false_positive_rate"] for g in stable_groups]

    dp_diff = round(max(sel_rates) - min(sel_rates), 4) if sel_rates else 0.0
    eo_diff = round(max(tprs) - min(tprs), 4) if tprs else 0.0
    fpr_diff = round(max(fprs) - min(fprs), 4) if fprs else 0.0

    return {
        "attribute": sensitive_col,
        "groups": group_metrics,
        "demographic_parity_difference": dp_diff,
        "equal_opportunity_difference": eo_diff,
        "false_positive_rate_difference": fpr_diff,
        "stable_group_threshold": 25,
    }


def build_full_fairness_report(
    X_test: pd.DataFrame,
    y_test: np.ndarray,
    model_predictions: dict[str, np.ndarray],
    best_model_key: str,
) -> dict[str, Any]:
    """Evaluate fairness across sex and race for all trained models."""
    by_model: dict[str, Any] = {}
    for model_key, y_pred in model_predictions.items():
        sex_report = evaluate_group_fairness(X_test, y_test, y_pred, "sex")
        race_report = evaluate_group_fairness(X_test, y_test, y_pred, "race")
        by_model[model_key] = {
            "sex": sex_report,
            "race": race_report,
        }

    return {
        "best_model": best_model_key,
        "evaluated_on": f"{len(X_test)} held-out test records",
        "by_model": by_model,
        "primary_report": by_model[best_model_key],
        "limitations": FAIRNESS_LIMITATIONS,
        "ethical_policy": (
            "Sensitive attributes are evaluated transparently and are never used to "
            "manually adjust or override individual predictions."
        ),
    }


@lru_cache(maxsize=1)
def get_fairness_report() -> dict[str, Any]:
    """Load persisted fairness report generated from held-out test evaluation."""
    if not FAIRNESS_REPORT_PATH.exists():
        raise FileNotFoundError(
            "Fairness report not found. Run model training before querying fairness."
        )
    with FAIRNESS_REPORT_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def clear_fairness_cache() -> None:
    get_fairness_report.cache_clear()
