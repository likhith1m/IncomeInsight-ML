from __future__ import annotations

import io
import zipfile
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

BACKEND_DIR = Path(__file__).resolve().parents[2]
DATA_ZIP_PATH = BACKEND_DIR / "data" / "adult.zip"
MODELS_DIR = BACKEND_DIR / "models"

RAW_COLUMNS: list[str] = [
    "age",
    "workclass",
    "fnlwgt",
    "education",
    "education_num",
    "marital_status",
    "occupation",
    "relationship",
    "race",
    "sex",
    "capital_gain",
    "capital_loss",
    "hours_per_week",
    "native_country",
    "income",
]

NUMERICAL_FEATURES: list[str] = [
    "age",
    "capital_gain",
    "capital_loss",
    "hours_per_week",
]

CATEGORICAL_FEATURES: list[str] = [
    "workclass",
    "education",
    "marital_status",
    "occupation",
    "relationship",
    "race",
    "sex",
    "native_country",
]

MODEL_FEATURES: list[str] = NUMERICAL_FEATURES + CATEGORICAL_FEATURES
EXCLUDED_FEATURES: dict[str, str] = {
    "fnlwgt": "Census sampling weight excluded to follow modelling constraints and prevent survey-weight leakage.",
    "education_num": "Ordinal mirror of 'education' excluded to eliminate 1-to-1 feature redundancy.",
}
TARGET_COLUMN = "income"
RANDOM_STATE = 42


def load_raw_adult_data(zip_path: Path = DATA_ZIP_PATH) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Load adult.data and adult.test directly from adult.zip without altering the archive."""
    if not zip_path.exists():
        raise FileNotFoundError(f"Dataset archive not found at {zip_path}")

    with zipfile.ZipFile(zip_path, "r") as zf:
        archive_files = zf.namelist()
        with zf.open("adult.data") as f_train:
            df_train = pd.read_csv(
                io.BytesIO(f_train.read()),
                names=RAW_COLUMNS,
                skipinitialspace=True,
                na_values=["?"],
                keep_default_na=True,
            )
        with zf.open("adult.test") as f_test:
            df_test = pd.read_csv(
                io.BytesIO(f_test.read()),
                names=RAW_COLUMNS,
                skipinitialspace=True,
                skiprows=1,
                na_values=["?"],
                keep_default_na=True,
            )

    df_train["source_split"] = "adult.data"
    df_test["source_split"] = "adult.test"

    combined = pd.concat([df_train, df_test], ignore_index=True)

    # Clean whitespace and trailing '.' present in adult.test target labels
    for col in combined.select_dtypes(include=["object"]).columns:
        combined[col] = combined[col].apply(
            lambda v: v.strip() if isinstance(v, str) else v
        )
    combined[TARGET_COLUMN] = combined[TARGET_COLUMN].str.rstrip(".")

    meta = {
        "archive_files": archive_files,
        "raw_train_rows": int(len(df_train)),
        "raw_test_rows": int(len(df_test)),
        "raw_combined_rows": int(len(combined)),
    }
    return combined, meta


def prepare_clean_dataframe(
    zip_path: Path = DATA_ZIP_PATH,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Clean target labels, check duplicates, and drop duplicate rows prior to splitting."""
    raw_df, meta = load_raw_adult_data(zip_path)
    feature_and_target = RAW_COLUMNS
    duplicate_count = int(raw_df.duplicated(subset=feature_and_target).sum())
    dedup_df = raw_df.drop_duplicates(subset=feature_and_target).reset_index(drop=True)

    meta["duplicate_rows_removed"] = duplicate_count
    meta["unique_rows"] = int(len(dedup_df))
    return dedup_df, meta


def split_dataset(df: pd.DataFrame) -> dict[str, Any]:
    """Perform leakage-free stratified train/calibration/test split."""
    X = df[MODEL_FEATURES].copy()
    y = (df[TARGET_COLUMN] == ">50K").astype(int)

    X_train_full, X_test, y_train_full, y_test = train_test_split(
        X,
        y,
        test_size=0.20,
        stratify=y,
        random_state=RANDOM_STATE,
    )

    # Carve a stratified calibration split from training data only (never touches X_test)
    X_train, X_cal, y_train, y_cal = train_test_split(
        X_train_full,
        y_train_full,
        test_size=0.15,
        stratify=y_train_full,
        random_state=RANDOM_STATE,
    )

    return {
        "X_train_full": X_train_full,
        "y_train_full": y_train_full,
        "X_train": X_train,
        "y_train": y_train,
        "X_cal": X_cal,
        "y_cal": y_cal,
        "X_test": X_test,
        "y_test": y_test,
    }


def build_preprocessor() -> ColumnTransformer:
    """Create scikit-learn ColumnTransformer fitted strictly on training data."""
    numeric_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )

    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="constant", fill_value="Unknown")),
            (
                "encoder",
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
            ),
        ]
    )

    return ColumnTransformer(
        transformers=[
            ("num", numeric_pipeline, NUMERICAL_FEATURES),
            ("cat", categorical_pipeline, CATEGORICAL_FEATURES),
        ],
        remainder="drop",
        verbose_feature_names_out=True,
    )


def get_feature_schema(df: pd.DataFrame) -> dict[str, Any]:
    """Extract valid categorical options and numeric ranges from the dataset."""
    categories: dict[str, list[str]] = {}
    for col in CATEGORICAL_FEATURES:
        vals = sorted(
            {str(v) for v in df[col].dropna().unique()}
        )
        categories[col] = vals

    numeric_bounds: dict[str, dict[str, float]] = {}
    for col in NUMERICAL_FEATURES:
        numeric_bounds[col] = {
            "min": float(df[col].min()),
            "max": float(df[col].max()),
            "median": float(df[col].median()),
            "mean": round(float(df[col].mean()), 2),
        }

    return {
        "numerical_features": NUMERICAL_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "excluded_features": EXCLUDED_FEATURES,
        "categories": categories,
        "numeric_bounds": numeric_bounds,
    }
