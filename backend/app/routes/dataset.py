from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query

from app.services.data_service import compute_dataset_analytics

router = APIRouter(prefix="/api/dataset", tags=["dataset"])


@router.get("/overview")
def dataset_overview():
    try:
        return compute_dataset_analytics()["overview"]
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load dataset overview: {exc}") from exc


@router.get("/distribution")
def dataset_distribution():
    try:
        return compute_dataset_analytics()["distribution"]
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to compute distribution: {exc}") from exc


@router.get("/missing-values")
def dataset_missing_values():
    try:
        return compute_dataset_analytics()["missing_values"]
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to inspect missing values: {exc}") from exc


@router.get("/cleaning")
def dataset_cleaning():
    try:
        return compute_dataset_analytics()["cleaning"]
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to inspect cleaning report: {exc}") from exc


@router.get("/preview")
def dataset_preview(
    limit: int = Query(default=12, ge=1, le=50),
    offset: int = Query(default=0, ge=0, le=50),
    income: str = Query(default="all"),
):
    try:
        rows = compute_dataset_analytics()["preview_rows"]
        if income in ("<=50K", ">50K"):
            rows = [r for r in rows if r["income"] == income]
        total = len(rows)
        return {
            "total_preview_pool": total,
            "rows": rows[offset : offset + limit],
        }
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to load dataset preview: {exc}") from exc
