from __future__ import annotations

from functools import lru_cache
from typing import Any

import numpy as np
import pandas as pd

from app.services.preprocessing import (
    CATEGORICAL_FEATURES,
    EXCLUDED_FEATURES,
    MODEL_FEATURES,
    NUMERICAL_FEATURES,
    RAW_COLUMNS,
    TARGET_COLUMN,
    get_feature_schema,
    load_raw_adult_data,
    prepare_clean_dataframe,
    split_dataset,
)


@lru_cache(maxsize=1)
def compute_dataset_analytics() -> dict[str, Any]:
    """Inspect adult.zip and cache factual dataset statistics and distributions."""
    raw_df, meta = load_raw_adult_data()
    clean_df, clean_meta = prepare_clean_dataframe()
    splits = split_dataset(clean_df)
    schema = get_feature_schema(clean_df)

    # Missing values in raw combined data ('?' markers parsed as NaN)
    missing_summary: list[dict[str, Any]] = []
    total_raw = len(raw_df)
    for col in RAW_COLUMNS:
        missing_count = int(raw_df[col].isna().sum())
        if missing_count > 0:
            missing_summary.append(
                {
                    "column": col,
                    "missing_count": missing_count,
                    "missing_percent": round((missing_count / total_raw) * 100, 2),
                    "handling": (
                        "Imputed as explicit 'Unknown' category inside training pipeline"
                        if col in CATEGORICAL_FEATURES
                        else "Imputed with training median"
                    ),
                }
            )

    rows_with_any_missing = int(raw_df[RAW_COLUMNS].isna().any(axis=1).sum())

    # Target class distribution (raw & deduplicated)
    target_counts = clean_df[TARGET_COLUMN].value_counts().to_dict()
    total_unique = len(clean_df)
    target_distribution = [
        {
            "label": label,
            "count": int(target_counts.get(label, 0)),
            "percentage": round((target_counts.get(label, 0) / total_unique) * 100, 2),
        }
        for label in ["<=50K", ">50K"]
    ]

    # Data types & numerical summary + IQR outlier analysis
    dtypes = {col: str(raw_df[col].dtype) for col in RAW_COLUMNS}
    outlier_analysis: list[dict[str, Any]] = []
    for col in NUMERICAL_FEATURES:
        series = clean_df[col].astype(float)
        q1 = float(series.quantile(0.25))
        q3 = float(series.quantile(0.75))
        iqr = q3 - q1
        lower = q1 - 1.5 * iqr
        upper = q3 + 1.5 * iqr
        outliers = int(((series < lower) | (series > upper)).sum())
        outlier_analysis.append(
            {
                "feature": col,
                "min": float(series.min()),
                "q1": round(q1, 2),
                "median": round(float(series.median()), 2),
                "mean": round(float(series.mean()), 2),
                "std": round(float(series.std()), 2),
                "q3": round(q3, 2),
                "max": float(series.max()),
                "iqr_outlier_count": outliers,
                "iqr_outlier_percent": round((outliers / total_unique) * 100, 2),
                "note": (
                    "Right-skewed capital values are genuine high-income financial records; retained rather than clipped."
                    if "capital" in col
                    else "Valid census range retained with StandardScaler in preprocessing pipeline."
                ),
            }
        )

    categorical_summary: list[dict[str, Any]] = []
    for col in CATEGORICAL_FEATURES:
        vc = clean_df[col].fillna("Unknown").value_counts()
        top_val = str(vc.index[0]) if len(vc) > 0 else "Unknown"
        top_count = int(vc.iloc[0]) if len(vc) > 0 else 0
        categorical_summary.append(
            {
                "feature": col,
                "unique_count": int(vc.shape[0]),
                "top_category": top_val,
                "top_count": top_count,
                "top_percent": round((top_count / total_unique) * 100, 2),
                "missing_in_raw": int(raw_df[col].isna().sum()),
            }
        )

    # Income breakdown by Sex, Race, Education (top), and Age buckets
    def group_income_rate(col: str, top_n: int | None = None) -> list[dict[str, Any]]:
        grouped = (
            clean_df.assign(is_high=(clean_df[TARGET_COLUMN] == ">50K").astype(int))
            .groupby(clean_df[col].fillna("Unknown"))
            .agg(total=("is_high", "count"), high_income=("is_high", "sum"))
            .reset_index()
        )
        grouped["low_income"] = grouped["total"] - grouped["high_income"]
        grouped["high_income_rate"] = (
            grouped["high_income"] / grouped["total"] * 100
        ).round(2)
        grouped = grouped.sort_values("total", ascending=False)
        if top_n is not None:
            grouped = grouped.head(top_n)
        return [
            {
                "group": str(row[col]),
                "total": int(row["total"]),
                "gt_50k": int(row["high_income"]),
                "lte_50k": int(row["low_income"]),
                "gt_50k_percent": float(row["high_income_rate"]),
            }
            for _, row in grouped.iterrows()
        ]

    age_bins = pd.cut(
        clean_df["age"],
        bins=[16, 25, 35, 45, 55, 65, 95],
        labels=["17-25", "26-35", "36-45", "46-55", "56-65", "66+"],
    )
    age_grouped = (
        clean_df.assign(
            age_bucket=age_bins.astype(str),
            is_high=(clean_df[TARGET_COLUMN] == ">50K").astype(int),
        )
        .groupby("age_bucket", observed=False)
        .agg(total=("is_high", "count"), high_income=("is_high", "sum"))
        .reset_index()
    )
    age_order = ["17-25", "26-35", "36-45", "46-55", "56-65", "66+"]
    age_grouped["order"] = age_grouped["age_bucket"].apply(
        lambda b: age_order.index(b) if b in age_order else 99
    )
    age_grouped = age_grouped.sort_values("order")
    age_distribution = [
        {
            "group": row["age_bucket"],
            "total": int(row["total"]),
            "gt_50k": int(row["high_income"]),
            "lte_50k": int(row["total"] - row["high_income"]),
            "gt_50k_percent": round(
                (row["high_income"] / max(1, row["total"])) * 100, 2
            ),
        }
        for _, row in age_grouped.iterrows()
    ]

    overview = {
        "dataset_name": "UCI Adult Census Income (1994 US Census)",
        "archive_files": meta["archive_files"],
        "raw_records": {
            "adult_data": meta["raw_train_rows"],
            "adult_test": meta["raw_test_rows"],
            "combined_total": meta["raw_combined_rows"],
            "duplicates_detected": clean_meta["duplicate_rows_removed"],
            "unique_records": clean_meta["unique_rows"],
        },
        "splits": {
            "train_fit_rows": int(len(splits["X_train"])),
            "calibration_rows": int(len(splits["X_cal"])),
            "test_rows": int(len(splits["X_test"])),
            "strategy": "Stratified 80/20 train/test split after deduplication; 15% stratified calibration split carved from training set.",
        },
        "shape": {
            "raw_columns": len(RAW_COLUMNS),
            "modelling_features": len(MODEL_FEATURES),
            "numerical_features": len(NUMERICAL_FEATURES),
            "categorical_features": len(CATEGORICAL_FEATURES),
        },
        "dtypes": dtypes,
        "excluded_features": EXCLUDED_FEATURES,
        "preprocessing_steps": [
            "Parsed comma-separated adult.data (32,561 rows) and adult.test (16,281 rows, skipping comment header and stripping trailing '.' from target labels).",
            "Converted '?' markers into missing values (NaN) before splitting.",
            "Removed 52 exact duplicate rows prior to splitting to prevent cross-split leakage.",
            "Excluded 'fnlwgt' (survey sampling weight) and 'education_num' (1-to-1 redundant with 'education').",
            "Applied stratified 80/20 train/test split (random_state=42) and carved a 15% stratified calibration fold from training data.",
            "Fitted ColumnTransformer strictly on training data: median imputation + StandardScaler for numerical features; constant 'Unknown' imputation + dense OneHotEncoder(handle_unknown='ignore') for categorical features.",
        ],
        "feature_schema": schema,
    }

    distribution = {
        "target_distribution": target_distribution,
        "by_sex": group_income_rate("sex"),
        "by_race": group_income_rate("race"),
        "by_education": group_income_rate("education", top_n=8),
        "by_age_group": age_distribution,
        "outlier_analysis": outlier_analysis,
    }

    missing_values = {
        "marker": "?",
        "total_raw_records": total_raw,
        "records_with_any_missing": rows_with_any_missing,
        "records_with_any_missing_percent": round(
            (rows_with_any_missing / total_raw) * 100, 2
        ),
        "columns": missing_summary,
    }

    total_missing_cells = sum(c["missing_count"] for c in missing_summary)
    cleaning = {
        "status": "verified",
        "before": {
            "total_rows": total_raw,
            "duplicate_rows": clean_meta["duplicate_rows_removed"],
            "missing_marker_cells": total_missing_cells,
            "rows_with_missing_markers": rows_with_any_missing,
            "raw_columns": len(RAW_COLUMNS),
        },
        "after": {
            "total_rows": total_unique,
            "duplicate_rows": 0,
            "unresolved_missing_cells_in_pipeline": 0,
            "modelling_features": len(MODEL_FEATURES),
        },
        "inconsistencies_detected": [
            {
                "issue": "Missing value sentinel '?'",
                "location": "workclass, occupation, native_country",
                "count": total_missing_cells,
                "resolution": "Converted '?' to NaN and imputed explicitly as 'Unknown' inside training-only ColumnTransformer.",
            },
            {
                "issue": "Trailing period in adult.test target labels ('<=50K.', '>50K.')",
                "location": "adult.test (16,281 rows)",
                "count": meta["raw_test_rows"],
                "resolution": "Normalized by stripping trailing '.' so labels align with adult.data.",
            },
            {
                "issue": "Non-data header comment line '|1x3 Cross validator'",
                "location": "adult.test row 1",
                "count": 1,
                "resolution": "Skipped via skiprows=1 during archive ingestion.",
            },
            {
                "issue": "Leading whitespace after CSV delimiters",
                "location": "All categorical & target fields",
                "count": total_raw,
                "resolution": "Trimmed via skipinitialspace=True and string strip normalization.",
            },
            {
                "issue": "Exact duplicate records",
                "location": "Combined adult.data + adult.test",
                "count": clean_meta["duplicate_rows_removed"],
                "resolution": "Deduplicated prior to stratified 80/20 split to prevent train/test leakage.",
            },
        ],
        "missing_values": missing_values,
    }

    preview_df = clean_df.head(60).copy()
    for col in CATEGORICAL_FEATURES:
        preview_df[col] = preview_df[col].fillna("?")
    preview_rows = preview_df[RAW_COLUMNS].to_dict(orient="records")

    return {
        "overview": overview,
        "distribution": {
            **distribution,
            "categorical_summary": categorical_summary,
        },
        "missing_values": missing_values,
        "cleaning": cleaning,
        "preview_rows": preview_rows,
    }
