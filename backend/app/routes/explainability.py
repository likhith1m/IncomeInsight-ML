from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.services.explanation_service import (
    explain_single_prediction,
    get_global_importance,
)
from app.utils.schemas import ExplainRequest

router = APIRouter(prefix="/api", tags=["explainability"])


@router.get("/explain/global")
def global_explain_endpoint():
    try:
        return get_global_importance()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load global importance: {exc}") from exc


@router.post("/explain")
def explain_endpoint(payload: ExplainRequest):
    try:
        return explain_single_prediction(payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Explanation failed: {exc}") from exc
