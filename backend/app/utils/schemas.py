from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator


ModelKey = Literal["logistic_regression", "decision_tree", "random_forest", "best"]


class PredictionInput(BaseModel):
    age: int = Field(..., ge=17, le=90, description="Age in years (17-90)")
    workclass: str = Field(..., min_length=1)
    education: str = Field(..., min_length=1)
    marital_status: str = Field(..., min_length=1)
    occupation: str = Field(..., min_length=1)
    relationship: str = Field(..., min_length=1)
    race: str = Field(..., min_length=1)
    sex: str = Field(..., min_length=1)
    capital_gain: float = Field(..., ge=0, le=99999)
    capital_loss: float = Field(..., ge=0, le=99999)
    hours_per_week: int = Field(..., ge=1, le=99)
    native_country: str = Field(..., min_length=1)
    model_name: ModelKey = Field(default="best")

    @field_validator(
        "workclass",
        "education",
        "marital_status",
        "occupation",
        "relationship",
        "race",
        "sex",
        "native_country",
    )
    @classmethod
    def strip_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty or whitespace.")
        return cleaned


class ExplainRequest(PredictionInput):
    top_k: int = Field(default=8, ge=3, le=12)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    last_prediction_input: PredictionInput | None = None
    model_name: ModelKey = Field(default="best")


class ChatResponse(BaseModel):
    intent: str
    reply: str
    visualization_type: str | None = None
    data: dict[str, Any] | None = None
    suggestions: list[str] = Field(default_factory=list)
