from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes import chat, dataset, explainability, fairness, models, prediction
from app.services.data_service import compute_dataset_analytics
from app.services.explanation_service import get_global_importance
from app.services.fairness_service import get_fairness_report
from app.services.prediction_service import METRICS_SUMMARY_PATH, load_model_bundle
from app.services.training_service import train_and_evaluate_all

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("incomeinsight")


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Ensure trained pipelines exist and warm-load saved artifacts once on startup."""
    if not METRICS_SUMMARY_PATH.exists():
        logger.info("No saved models found on startup; running one-time training...")
        train_and_evaluate_all()
    else:
        logger.info("Loading persisted ML pipelines and analytics artifacts...")
    compute_dataset_analytics()
    bundle = load_model_bundle()
    get_global_importance()
    get_fairness_report()
    logger.info("IncomeInsight API ready. Best model: %s", bundle["summary"]["best_model_name"])
    yield


app = FastAPI(
    title="IncomeInsight API",
    description="Explainable and Fairness-Aware Income Prediction System (UCI Adult Census Income)",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dataset.router)
app.include_router(models.router)
app.include_router(prediction.router)
app.include_router(explainability.router)
app.include_router(fairness.router)
app.include_router(chat.router)


@app.get("/api/health", tags=["health"])
def health_check():
    bundle = load_model_bundle()
    summary = bundle["summary"]
    return {
        "status": "ok",
        "service": "IncomeInsight API",
        "best_model": summary["best_model"],
        "best_model_name": summary["best_model_name"],
        "models_loaded": list(bundle["calibrated_models"].keys()),
    }
