"""Load saved artifacts and produce affordability recommendations."""

import os
import sys
import joblib
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from src.affordability.rules import recommend, MAX_DTI
from src.affordability.preprocessing import FEATURE_COLUMNS

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MODEL_PATH = os.path.join(BASE, "models", "affordability_model.joblib")

_model = None


def load_model():
    global _model
    if _model is None:
        _model = joblib.load(MODEL_PATH)
    return _model


def predict_affordable(financials, annual_rate, months):
    model = load_model()
    row = {
        "monthly_income": financials.get("monthly_income", 0),
        "other_income": financials.get("other_income", 0),
        "monthly_expenses": financials.get("monthly_expenses", 0),
        "existing_emi": financials.get("existing_emi", 0),
        "existing_loans": financials.get("existing_loans", 0),
        "work_experience": financials.get("work_experience", 0),
        "employment_type": financials.get("employment_type", "salaried"),
        "interest_rate": annual_rate,
        "tenure_months": months,
    }
    X = pd.DataFrame([row])[FEATURE_COLUMNS]
    return float(model.predict(X)[0])


def advise(financials, requested_amount, annual_rate, months, max_dti=MAX_DTI):
    rec = recommend(financials, requested_amount, annual_rate, months, max_dti)
    try:
        pred = predict_affordable(financials, annual_rate, months)
    except Exception:
        pred = None
    rec["predicted_max_affordable"] = round(pred, 2) if pred is not None else None
    # Safety: recommended never exceeds the transparent rule limit.
    rec["recommended_amount"] = max(
        0.0, min(rec["recommended_amount"], rec["rule_max_affordable"])
    )
    return rec


if __name__ == "__main__":
    demo = {
        "monthly_income": 60000,
        "other_income": 5000,
        "monthly_expenses": 20000,
        "existing_emi": 5000,
        "existing_loans": 1,
        "work_experience": 6,
        "employment_type": "salaried",
    }
    import json
    print(json.dumps(advise(demo, 300000, 10, 24), indent=2))