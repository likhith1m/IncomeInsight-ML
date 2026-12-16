from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.services.prediction_service import MODEL_LABELS, load_model_bundle
from app.services.preprocessing import MODELS_DIR
from app.services.training_service import train_and_evaluate_all

router = APIRouter(prefix="/api/models", tags=["models"])

MODEL_HYPERPARAMETERS: dict[str, dict[str, object]] = {
    "logistic_regression": {
        "description": "Linear probabilistic classifier optimizing L2-regularized log-loss over standardized numeric and one-hot categorical features.",
        "hyperparameters": {"C": 1.0, "max_iter": 1000, "penalty": "l2", "random_state": 42},
        "calibration_method": "sigmoid",
    },
    "decision_tree": {
        "description": "Interpretable depth-constrained CART decision tree capturing non-linear threshold rules while preventing leaf overfitting.",
        "hyperparameters": {"max_depth": 12, "min_samples_leaf": 20, "criterion": "gini", "random_state": 42},
        "calibration_method": "isotonic",
    },
    "random_forest": {
        "description": "Bagged ensemble of 120 decision trees reducing variance and capturing complex feature interactions across census attributes.",
        "hyperparameters": {"n_estimators": 120, "max_depth": 16, "min_samples_leaf": 5, "random_state": 42},
        "calibration_method": "isotonic",
    },
}


@router.get("/metrics")
def get_models_metrics():
    try:
        summary = load_model_bundle()["summary"]
        return summary
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load model metrics: {exc}") from exc


@router.get("/comparison")
def get_models_comparison():
    try:
        summary = load_model_bundle()["summary"]
        comparison_rows = []
        for key, info in summary["models"].items():
            comparison_rows.append(
                {
                    "key": key,
                    "name": info["name"],
                    "is_best": key == summary["best_model"],
                    **info["metrics"],
                    "calibrated_brier": info["calibration"]["calibrated_brier"],
                    "calibrated_ece": info["calibration"]["calibrated_ece"],
                    "confusion_matrix": info["confusion_matrix"],
                }
            )
        comparison_rows.sort(key=lambda r: r["roc_auc"], reverse=True)
        return {
            "best_model": summary["best_model"],
            "best_model_name": summary["best_model_name"],
            "selection_criterion": summary["selection_criterion"],
            "dataset_rows": summary["dataset_rows"],
            "comparison": comparison_rows,
            "curves": {
                k: {"roc_curve": v["roc_curve"], "pr_curve": v["pr_curve"]}
                for k, v in summary["models"].items()
            },
        }
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load model comparison: {exc}") from exc


@router.get("/status")
def get_models_status():
    try:
        bundle = load_model_bundle()
        summary = bundle["summary"]
        sample_pipe = bundle["pipelines"][summary["best_model"]]
        preprocessor = sample_pipe.named_steps["preprocessor"]
        encoded_features = int(len(preprocessor.get_feature_names_out()))

        models_info = []
        for key, label in MODEL_LABELS.items():
            pipe_path = MODELS_DIR / f"{key}_pipeline.joblib"
            cal_path = MODELS_DIR / f"{key}_calibrated.joblib"
            size_kb = round(
                (
                    (pipe_path.stat().st_size if pipe_path.exists() else 0)
                    + (cal_path.stat().st_size if cal_path.exists() else 0)
                )
                / 1024,
                1,
            )
            models_info.append(
                {
                    "key": key,
                    "name": label,
                    "trained": pipe_path.exists() and cal_path.exists(),
                    "saved_artifact": f"{key}_pipeline.joblib",
                    "artifact_size_kb": size_kb,
                    "is_best": key == summary["best_model"],
                    **MODEL_HYPERPARAMETERS[key],
                    "metrics": summary["models"][key]["metrics"],
                }
            )

        return {
            "status": "trained",
            "generated_at": summary["generated_at"],
            "best_model": summary["best_model"],
            "best_model_name": summary["best_model_name"],
            "encoded_feature_count": encoded_features,
            "dataset_rows": summary["dataset_rows"],
            "models": models_info,
        }
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to inspect model status: {exc}") from exc


@router.post("/train")
def trigger_model_training():
    try:
        summary = train_and_evaluate_all()
        return {
            "status": "completed",
            "generated_at": summary["generated_at"],
            "best_model": summary["best_model"],
            "best_model_name": summary["best_model_name"],
            "models": {
                k: v["metrics"] for k, v in summary["models"].items()
            },
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Training failed: {exc}") from exc
