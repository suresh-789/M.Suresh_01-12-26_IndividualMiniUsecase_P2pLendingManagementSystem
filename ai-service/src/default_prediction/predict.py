"""Reusable default prediction using saved artifacts (no retraining)."""

import os
import sys
import json
import joblib
import numpy as np
import pandas as pd

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from src.default_prediction.config import FEATURE_COLUMNS, RISK_CATEGORIES

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MODEL_PATH = os.path.join(BASE, "models", "default_prediction", "default_model.joblib")
CONFIG_PATH = os.path.join(BASE, "models", "default_prediction", "default_config.json")

_model = None
_config = None


def load_artifacts():
    global _model, _config
    if _model is None:
        _model = joblib.load(MODEL_PATH)
    if _config is None:
        with open(CONFIG_PATH, encoding="utf-8") as f:
            _config = json.load(f)
    return _model, _config


def risk_category(prob, categories=RISK_CATEGORIES):
    for c in categories:
        if c["min"] <= prob < c["max"]:
            return c["name"]
    return categories[-1]["name"]


def _validate(fin):
    """Return list of validation warnings; never silently trust invalid data."""
    warnings = []
    for k in ["monthly_income", "other_income", "monthly_expenses", "existing_emi", "requested_amount"]:
        v = fin.get(k, 0)
        if v is None or (isinstance(v, (int, float)) and v < 0):
            warnings.append(f"{k} is missing or negative; treated as 0.")
    if fin.get("monthly_income", 0) is not None and fin.get("monthly_income", 0) < 0:
        warnings.append("Negative monthly_income is invalid.")
    if fin.get("requested_amount", 0) is not None and fin.get("requested_amount", 0) <= 0:
        warnings.append("requested_amount must be positive.")
    if fin.get("tenure_months", 0) is not None and fin.get("tenure_months", 0) <= 0:
        warnings.append("tenure_months must be positive.")
    return warnings


def predict_default(financials):
    """
    financials: application-time dict with keys matching FEATURE_COLUMNS.
    Returns probability, percentage, risk category, model, threshold, contributors, warnings.
    """
    model, config = load_artifacts()
    threshold = config["threshold"]

    raw = {k: financials.get(k) for k in FEATURE_COLUMNS}
    warnings = _validate(raw)

    # Coerce numerics safely; unseen categoricals are handled by OneHotEncoder(handle_unknown="ignore").
    row = {}
    for k in FEATURE_COLUMNS:
        v = raw.get(k)
        if k == "employment_type":
            row[k] = v if v is not None else "unknown"
        else:
            try:
                row[k] = float(v) if v is not None else 0.0
            except (TypeError, ValueError):
                warnings.append(f"{k} invalid; set to 0.")
                row[k] = 0.0

    X = pd.DataFrame([row])[FEATURE_COLUMNS]
    prob = float(model.predict_proba(X)[:, 1][0])
    prob = min(max(prob, 0.0), 1.0)
    category = risk_category(prob, config["risk_categories"])

    contributors = []
    try:
        names = model.named_steps["prep"].get_feature_names_out()
        imp = model.named_steps["model"].feature_importances_
        order = np.argsort(imp)[::-1][:5]
        contributors = [{"feature": str(names[i]), "importance": float(imp[i])} for i in order]
    except Exception:
        contributors = []

    return {
        "default_probability": round(prob, 4),
        "default_probability_percentage": round(prob * 100, 2),
        "risk_category": category,
        "model_name": config["selected_model"],
        "decision_threshold": threshold,
        "main_contributors": contributors,
        "warnings": warnings,
        "note": "Experimental synthetic model. Not a real-world credit-risk estimate. "
                "Decision support only; an authorized admin makes the final decision.",
    }


if __name__ == "__main__":
    demo = {
        "monthly_income": 60000, "other_income": 5000, "monthly_expenses": 20000,
        "existing_emi": 5000, "existing_loans": 1, "work_experience": 6,
        "employment_type": "salaried", "requested_amount": 300000,
        "interest_rate": 10, "tenure_months": 24,
        "loan_to_income_ratio": 4.6, "debt_to_income_ratio": 0.18,
    }
    print(json.dumps(predict_default(demo), indent=2))