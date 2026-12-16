from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.services.fairness_service import get_fairness_report

router = APIRouter(prefix="/api/fairness", tags=["fairness"])


@router.get("/report")
def fairness_report_endpoint():
    try:
        return get_fairness_report()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load fairness report: {exc}") from exc
