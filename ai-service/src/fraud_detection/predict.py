"""Reusable anomaly detection using saved Isolation Forest artifacts."""

import os
import sys
import json
import joblib
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from src.fraud_detection.config import (
    APP_FEATURES,
    TX_FEATURES,
    RISK_THRESHOLDS,
)

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MODELS = os.path.join(BASE, "models", "fraud_detection")
CONFIG_PATH = os.path.join(BASE, "evaluation", "fraud_detection", "metrics.json")

_app = None
_tx = None
_cfg = None


def load_artifacts():
    global _app, _tx, _cfg
    if _app is None:
        _app = (
            joblib.load(os.path.join(MODELS, "application_model.joblib")),
            joblib.load(os.path.join(MODELS, "application_preprocessor.joblib")),
        )
    if _tx is None:
        _tx = (
            joblib.load(os.path.join(MODELS, "transaction_model.joblib")),
            joblib.load(os.path.join(MODELS, "transaction_preprocessor.joblib")),
        )
    if _cfg is None:
        with open(CONFIG_PATH, encoding="utf-8") as f:
            _cfg = json.load(f)
    return _app, _tx, _cfg


def _risk_level(score, thresholds):
    if score >= thresholds["p90"]:
        return "HIGH"
    if score >= thresholds["p50"]:
        return "MEDIUM"
    return "LOW"


def _coerce_row(data, features):
    row = {}
    for k in features:
        v = data.get(k)
        if v is None:
            row[k] = "unknown" if k in ("employment_type", "transaction_type",
                                        "transaction_frequency", "transaction_status") else 0.0
        else:
            row[k] = v
    return row


def _flag(score, thresholds):
    return "REVIEW_REQUIRED" if score >= thresholds["p50"] else "NORMAL"


def detect_application_anomalies(application_data):
    (model, prep), (_, _), cfg = load_artifacts()
    thr = cfg["application_risk_thresholds"]
    row = _coerce_row(application_data, APP_FEATURES)
    X = pd.DataFrame([row])[APP_FEATURES]
    Xt = prep.transform(X)
    score = float(-model.decision_function(Xt)[0])

    unusual = _app_unusual(row)
    return {
        "record_id": application_data.get("loan_id", application_data.get("borrower_id")),
        "anomaly_score": round(score, 6),
        "flag": _flag(score, thr),
        "risk_level": _risk_level(score, thr),
        "main_unusual_features": unusual,
        "explanation": _app_explanation(unusual),
        "prototype": True,
        "note": "PROTOTYPE (uncalibrated). Anomaly indicator only; not proof of fraud. "
                "REVIEW_REQUIRED means human review — never auto-reject or block.",
    }


def _app_unusual(row):
    flags = []
    lti = row.get("loan_to_income_ratio", 0) or 0
    dti = row.get("debt_to_income_ratio", 0) or 0
    inc = row.get("monthly_income", 0) or 0
    amt = row.get("requested_amount", 0) or 0
    if lti > 8:
        flags.append(f"very high loan-to-income ratio ({lti:.2f})")
    if dti > 0.6:
        flags.append(f"high debt-to-income ratio ({dti:.2f})")
    if inc > 0 and amt / inc > 8:
        flags.append("requested amount far exceeds monthly income")
    return flags


def _app_explanation(unusual):
    if not unusual:
        return "No strong application-level anomaly indicators."
    return "Unusual: " + "; ".join(unusual) + ". Recommend human review."


def detect_transaction_anomalies(transaction_data):
    (_, _), (tx_model, tx_prep), cfg = load_artifacts()
    thr = cfg["transaction_risk_thresholds"]

    row = dict(transaction_data)
    if "transaction_date" in row and row["transaction_date"] is not None:
        dt = pd.to_datetime(row["transaction_date"], errors="coerce")
        row["dayofweek"] = dt.dayofweek if pd.notna(dt) else 0
        row["day"] = dt.day if pd.notna(dt) else 0
        row["month"] = dt.month if pd.notna(dt) else 0
    else:
        row.setdefault("dayofweek", 0)
        row.setdefault("day", 0)
        row.setdefault("month", 0)

    row = _coerce_row(row, TX_FEATURES)
    X = pd.DataFrame([row])[TX_FEATURES]
    Xt = tx_prep.transform(X)
    score = float(-tx_model.decision_function(Xt)[0])

    unusual = _tx_unusual(row)
    return {
        "record_id": transaction_data.get("transaction_id", transaction_data.get("borrower_id")),
        "anomaly_score": round(score, 6),
        "flag": _flag(score, thr),
        "risk_level": _risk_level(score, thr),
        "main_unusual_features": unusual,
        "explanation": _tx_explanation(unusual),
        "prototype": True,
        "note": "PROTOTYPE (uncalibrated). Anomaly indicator only; not proof of fraud. "
                "REVIEW_REQUIRED means human review — never auto-reject or block.",
    }


def _tx_unusual(row):
    flags = []
    amt = row.get("amount", 0) or 0
    if amt > 200000:
        flags.append(f"unusually large amount (₹{amt:,.0f})")
    t = row.get("transaction_type")
    if t == "investment" and amt > 100000:
        flags.append("large investment transaction")
    return flags


def _tx_explanation(unusual):
    if not unusual:
        return "No strong transaction-level anomaly indicators."
    return "Unusual: " + "; ".join(unusual) + ". Recommend human review."


if __name__ == "__main__":
    import json as _j
    app = {
        "loan_id": "L999999", "monthly_income": 20000, "other_income": 0,
        "monthly_expenses": 10000, "existing_emi": 2000, "existing_loans": 1,
        "work_experience": 2, "employment_type": "self-employed",
        "requested_amount": 4000000, "interest_rate": 18, "tenure_months": 60,
        "loan_to_income_ratio": 200.0, "debt_to_income_ratio": 1.2,
    }
    tx = {"transaction_id": "T999999", "borrower_id": "B000001",
          "transaction_type": "investment", "amount": 900000,
          "transaction_date": "2025-06-01", "transaction_frequency": "one-time",
          "transaction_status": "completed"}
    print(_j.dumps(detect_application_anomalies(app), indent=2))
    print(_j.dumps(detect_transaction_anomalies(tx), indent=2))