from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any

import joblib
import numpy as np
from sklearn.calibration import CalibratedClassifierCV, calibration_curve
from sklearn.ensemble import RandomForestClassifier
from sklearn.frozen import FrozenEstimator
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import StratifiedShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeClassifier

from app.services.explanation_service import (
    FEATURE_DISPLAY_NAMES,
    GLOBAL_IMPORTANCE_PATH,
    build_shap_explainer,
    clear_explanation_cache,
    extract_positive_class_shap,
    map_transformed_name_to_original,
)
from app.services.fairness_service import (
    FAIRNESS_REPORT_PATH,
    build_full_fairness_report,
    clear_fairness_cache,
)
from app.services.prediction_service import (
    METRICS_SUMMARY_PATH,
    MODEL_LABELS,
    SHAP_BACKGROUND_PATH,
    clear_model_cache,
)
from app.services.preprocessing import (
    MODEL_FEATURES,
    MODELS_DIR,
    RANDOM_STATE,
    build_preprocessor,
    prepare_clean_dataframe,
    split_dataset,
)

logger = logging.getLogger(__name__)


def _compute_ece(y_true: np.ndarray, probs: np.ndarray, n_bins: int = 10) -> tuple[float, list[dict[str, float]]]:
    """Compute Expected Calibration Error (ECE) and binned reliability curve."""
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(y_true)
    bin_rows: list[dict[str, float]] = []

    for i in range(n_bins):
        low, high = bins[i], bins[i + 1]
        if i == n_bins - 1:
            mask = (probs >= low) & (probs <= high)
        else:
            mask = (probs >= low) & (probs < high)
        count = int(mask.sum())
        if count > 0:
            avg_conf = float(probs[mask].mean())
            avg_acc = float(y_true[mask].mean())
            ece += (count / n) * abs(avg_acc - avg_conf)
            bin_rows.append(
                {
                    "bin_center": round((low + high) / 2, 2),
                    "mean_predicted_prob": round(avg_conf, 4),
                    "observed_fraction": round(avg_acc, 4),
                    "count": count,
                }
            )
    return round(float(ece), 5), bin_rows


def _downsample_curve(x_vals: np.ndarray, y_vals: np.ndarray, max_points: int = 42) -> list[dict[str, float]]:
    if len(x_vals) <= max_points:
        indices = np.arange(len(x_vals))
    else:
        indices = np.unique(np.linspace(0, len(x_vals) - 1, max_points, dtype=int))
    return [
        {"x": round(float(x_vals[i]), 4), "y": round(float(y_vals[i]), 4)}
        for i in indices
    ]


def _build_estimators() -> dict[str, tuple[Any, str]]:
    return {
        "logistic_regression": (
            LogisticRegression(max_iter=1000, C=1.0, random_state=RANDOM_STATE),
            "sigmoid",
        ),
        "decision_tree": (
            DecisionTreeClassifier(
                max_depth=12,
                min_samples_leaf=20,
                random_state=RANDOM_STATE,
            ),
            "isotonic",
        ),
        "random_forest": (
            RandomForestClassifier(
                n_estimators=120,
                max_depth=16,
                min_samples_leaf=5,
                random_state=RANDOM_STATE,
                n_jobs=-1,
            ),
            "isotonic",
        ),
    }


def train_and_evaluate_all() -> dict[str, Any]:
    """Train LR, Decision Tree, and Random Forest pipelines, calibrate, evaluate, and persist."""
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    logger.info("Loading and splitting Adult Census Income dataset...")
    clean_df, clean_meta = prepare_clean_dataframe()
    splits = split_dataset(clean_df)

    X_train = splits["X_train"]
    y_train = splits["y_train"].to_numpy()
    X_cal = splits["X_cal"]
    y_cal = splits["y_cal"].to_numpy()
    X_test = splits["X_test"]
    y_test = splits["y_test"].to_numpy()

    estimators = _build_estimators()
    models_report: dict[str, Any] = {}
    test_predictions: dict[str, np.ndarray] = {}
    trained_pipelines: dict[str, Pipeline] = {}

    for key, (clf, cal_method) in estimators.items():
        logger.info("Training %s...", MODEL_LABELS[key])
        pipeline = Pipeline(
            steps=[
                ("preprocessor", build_preprocessor()),
                ("classifier", clf),
            ]
        )
        pipeline.fit(X_train, y_train)

        # Fit probability calibration strictly on X_cal using FrozenEstimator (no test leakage)
        calibrator = CalibratedClassifierCV(
            FrozenEstimator(pipeline),
            method=cal_method,
        )
        calibrator.fit(X_cal, y_cal)

        # Evaluate on held-out test set
        raw_probs = pipeline.predict_proba(X_test)[:, 1]
        cal_probs = calibrator.predict_proba(X_test)[:, 1]
        y_pred = (cal_probs >= 0.5).astype(int)

        raw_brier = round(float(brier_score_loss(y_test, raw_probs)), 5)
        cal_brier = round(float(brier_score_loss(y_test, cal_probs)), 5)
        raw_ece, _ = _compute_ece(y_test, raw_probs)
        cal_ece, reliability_bins = _compute_ece(y_test, cal_probs)

        cm = confusion_matrix(y_test, y_pred, labels=[0, 1])
        tn, fp, fn, tp = [int(v) for v in cm.ravel()]

        fpr_arr, tpr_arr, _ = roc_curve(y_test, cal_probs)
        prec_arr, rec_arr, _ = precision_recall_curve(y_test, cal_probs)
        cls_report = classification_report(
            y_test,
            y_pred,
            target_names=["<=50K", ">50K"],
            output_dict=True,
        )

        # Save artifacts
        joblib.dump(pipeline, MODELS_DIR / f"{key}_pipeline.joblib", compress=3)
        joblib.dump(calibrator, MODELS_DIR / f"{key}_calibrated.joblib", compress=3)

        trained_pipelines[key] = pipeline
        test_predictions[key] = y_pred

        models_report[key] = {
            "key": key,
            "name": MODEL_LABELS[key],
            "metrics": {
                "accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
                "precision": round(float(precision_score(y_test, y_pred, zero_division=0)), 4),
                "recall": round(float(recall_score(y_test, y_pred, zero_division=0)), 4),
                "f1_score": round(float(f1_score(y_test, y_pred, zero_division=0)), 4),
                "roc_auc": round(float(roc_auc_score(y_test, cal_probs)), 4),
                "pr_auc": round(float(average_precision_score(y_test, cal_probs)), 4),
            },
            "calibration": {
                "method": cal_method,
                "raw_brier": raw_brier,
                "calibrated_brier": cal_brier,
                "raw_ece": raw_ece,
                "calibrated_ece": cal_ece,
                "reliability_bins": reliability_bins,
            },
            "confusion_matrix": {
                "matrix": [[tn, fp], [fn, tp]],
                "tn": tn,
                "fp": fp,
                "fn": fn,
                "tp": tp,
                "labels": ["<=50K", ">50K"],
            },
            "classification_report": cls_report,
            "roc_curve": _downsample_curve(fpr_arr, tpr_arr),
            "pr_curve": _downsample_curve(rec_arr, prec_arr),
        }

    # Select best model by held-out ROC-AUC (with F1-score as tiebreaker)
    best_model_key = max(
        models_report.keys(),
        key=lambda k: (
            models_report[k]["metrics"]["roc_auc"],
            models_report[k]["metrics"]["f1_score"],
        ),
    )

    # Save compact transformed SHAP background sample from X_train
    bg_sample = X_train.sample(n=min(100, len(X_train)), random_state=RANDOM_STATE)
    lr_prep = trained_pipelines["logistic_regression"].named_steps["preprocessor"]
    bg_transformed = lr_prep.transform(bg_sample)
    if hasattr(bg_transformed, "toarray"):
        bg_transformed = bg_transformed.toarray()
    joblib.dump(bg_transformed, SHAP_BACKGROUND_PATH, compress=3)

    # Compute global Permutation Importance & Mean |SHAP| on stratified test subsets
    logger.info("Computing permutation importance and global SHAP values...")
    sss_perm = StratifiedShuffleSplit(n_splits=1, test_size=min(2000, len(X_test)), random_state=RANDOM_STATE)
    _, perm_idx = next(sss_perm.split(X_test, y_test))
    X_perm = X_test.iloc[perm_idx]
    y_perm = y_test[perm_idx]

    sss_shap = StratifiedShuffleSplit(n_splits=1, test_size=min(350, len(X_test)), random_state=RANDOM_STATE)
    _, shap_idx = next(sss_shap.split(X_test, y_test))
    X_shap = X_test.iloc[shap_idx]

    global_importance_by_model: dict[str, Any] = {}
    for key, pipeline in trained_pipelines.items():
        perm = permutation_importance(
            pipeline,
            X_perm,
            y_perm,
            n_repeats=5,
            scoring="roc_auc",
            random_state=RANDOM_STATE,
            n_jobs=-1,
        )
        prep = pipeline.named_steps["preprocessor"]
        X_shap_t = prep.transform(X_shap)
        if hasattr(X_shap_t, "toarray"):
            X_shap_t = X_shap_t.toarray()
        feat_names_out = list(prep.get_feature_names_out())

        explainer = build_shap_explainer(key, pipeline, bg_transformed)
        shap_vals, _ = extract_positive_class_shap(explainer, X_shap_t, key)

        # Aggregate |SHAP| per row to original feature before averaging across samples
        orig_shap_matrix: dict[str, np.ndarray] = {
            feat: np.zeros(len(X_shap), dtype=float) for feat in MODEL_FEATURES
        }
        for col_idx, fname in enumerate(feat_names_out):
            orig = map_transformed_name_to_original(fname)
            if orig in orig_shap_matrix:
                orig_shap_matrix[orig] += shap_vals[:, col_idx]

        rows = []
        for idx_f, feat in enumerate(MODEL_FEATURES):
            mean_abs_shap = float(np.mean(np.abs(orig_shap_matrix[feat])))
            perm_mean = float(perm.importances_mean[idx_f])
            perm_std = float(perm.importances_std[idx_f])
            rows.append(
                {
                    "feature": feat,
                    "label": FEATURE_DISPLAY_NAMES.get(feat, feat),
                    "permutation_importance": round(perm_mean, 5),
                    "permutation_std": round(perm_std, 5),
                    "mean_abs_shap": round(mean_abs_shap, 5),
                }
            )
        rows.sort(key=lambda r: r["mean_abs_shap"], reverse=True)
        global_importance_by_model[key] = rows

    global_importance_payload = {
        "best_model": best_model_key,
        "best_model_name": MODEL_LABELS[best_model_key],
        "permutation_sample_size": int(len(X_perm)),
        "shap_sample_size": int(len(X_shap)),
        "scoring": "roc_auc",
        "by_model": global_importance_by_model,
        "primary_importance": global_importance_by_model[best_model_key],
        "note": (
            "Permutation importance measures ROC-AUC drop on held-out test records when a feature is shuffled; "
            "Mean |SHAP| measures average absolute feature attribution across test predictions."
        ),
    }
    with GLOBAL_IMPORTANCE_PATH.open("w", encoding="utf-8") as f:
        json.dump(global_importance_payload, f, indent=2)

    # Compute Fairness Report on held-out test set
    fairness_payload = build_full_fairness_report(
        X_test=X_test,
        y_test=y_test,
        model_predictions=test_predictions,
        best_model_key=best_model_key,
    )
    with FAIRNESS_REPORT_PATH.open("w", encoding="utf-8") as f:
        json.dump(fairness_payload, f, indent=2)

    # Persist Metrics & Comparison Summary
    summary_payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "random_state": RANDOM_STATE,
        "dataset_rows": {
            "unique_total": clean_meta["unique_rows"],
            "train_fit": int(len(X_train)),
            "calibration": int(len(X_cal)),
            "test_held_out": int(len(X_test)),
        },
        "selection_criterion": (
            "Best model selected by highest held-out test ROC-AUC (discriminative ranking across thresholds), "
            "with F1-score as tiebreaker."
        ),
        "best_model": best_model_key,
        "best_model_name": MODEL_LABELS[best_model_key],
        "models": models_report,
    }
    with METRICS_SUMMARY_PATH.open("w", encoding="utf-8") as f:
        json.dump(summary_payload, f, indent=2)

    clear_model_cache()
    clear_explanation_cache()
    clear_fairness_cache()
    logger.info("Training complete. Best model: %s", MODEL_LABELS[best_model_key])
    return summary_payload
