"""Preprocessing pipelines for application and transaction anomaly detection."""

from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler, OneHotEncoder

from .config import (
    APP_NUMERIC,
    APP_CATEGORICAL,
    TX_NUMERIC,
    TX_CATEGORICAL,
)


def _build(numeric_cols, categorical_cols):
    numeric = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore")),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("num", numeric, numeric_cols),
            ("cat", categorical, categorical_cols),
        ]
    )


def build_app_pipeline():
    return _build(APP_NUMERIC, APP_CATEGORICAL)


def build_tx_pipeline():
    return _build(TX_NUMERIC, TX_CATEGORICAL)