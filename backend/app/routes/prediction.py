from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.services.prediction_service import predict_income
from app.utils.schemas import PredictionInput

router = APIRouter(prefix="/api", tags=["prediction"])


@router.post("/predict")
def predict_endpoint(payload: PredictionInput):
    try:
        return predict_income(payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {exc}") from exc
