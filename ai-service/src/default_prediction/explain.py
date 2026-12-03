"""SHAP explainability for the default prediction model (Logistic Regression).

Explanations are on the LOG-ODDS scale (LinearExplainer on the logistic model's
decision function). SHAP values sum to the model's log-odds output for a prediction.
"""

import os
import sys
import json
import numpy as np
import pandas as pd
import joblib
import shap

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from src.default_prediction.config import (
    FEATURE_COLUMNS,
    RANDOM_STATE,
    TEST_SIZE,
    TARGET,
)
from src.default_prediction.predict import (
    load_artifacts,
    predict_default,
    risk_category,
)

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DATASETS = os.path.join(BASE, "datasets")
SHAP_DIR = os.path.join(BASE, "evaluation", "shap")

_explainer = None
_bg = None
_feat_names = None


def _transformed_names(pipeline):
    try:
        return list(pipeline.named_steps["prep"].get_feature_names_out())
    except Exception:
        return FEATURE_COLUMNS


def _load_training_background(pipeline, n=200):
    """Background from TRAINING data only (same split as training)."""
    from sklearn.model_selection import train_test_split

    borrowers = pd.read_csv(os.path.join(DATASETS, "borrowers.csv"))
    apps = pd.read_csv(os.path.join(DATASETS, "loan_applications.csv"))
    df = apps.merge(borrowers, on="borrower_id", how="left")
    X = df[FEATURE_COLUMNS]
    y = df[TARGET].astype(int)
    X_tr, _, _, _ = train_test_split(
        X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y
    )
    sample = X_tr.iloc[:n]
    return pipeline.named_steps["prep"].transform(sample)


def get_explainer():
    global _explainer, _bg, _feat_names
    if _explainer is None:
        model, _ = load_artifacts()
        _feat_names = _transformed_names(model)
        _bg = _load_training_background(model)
        estimator = model.named_steps["model"]
        _explainer = shap.LinearExplainer(estimator, _bg)
    return _explainer


def _shap_for_row(pipeline, row_dict):
    model, _ = load_artifacts()
    explainer = get_explainer()
    X = pd.DataFrame([row_dict])[FEATURE_COLUMNS]
    Xt = pipeline.named_steps["prep"].transform(X)
    sv = explainer.shap_values(Xt)
    sv = np.asarray(sv)
    if sv.ndim == 3:  # (classes, samples, features) -> positive class
        sv = sv[1]
    sv = sv.reshape(-1)
    return sv, np.asarray(Xt).reshape(-1)


def _map_name(transformed_name):
    """Map transformed name back to a readable original feature."""
    name = transformed_name
    for prefix in ("num__", "cat__"):
        if name.startswith(prefix):
            name = name[len(prefix):]
            break
    return name


def explain_default_prediction(borrower_data):
    """Return structured SHAP explanation for one application-time record."""
    model, config = load_artifacts()
    pipeline = model
    threshold = config["threshold"]

    # Safe coercion identical to predict.py.
    row = {}
    for k in FEATURE_COLUMNS:
        v = borrower_data.get(k)
        if k == "employment_type":
            row[k] = v if v is not None else "unknown"
        else:
            try:
                row[k] = float(v) if v is not None else 0.0
            except (TypeError, ValueError):
                row[k] = 0.0

    pred = predict_default(borrower_data)
    sv, xt = _shap_for_row(pipeline, row)
    xt_by_name = dict(zip(_feat_names, xt))

    pairs = sorted(zip(_feat_names, sv), key=lambda t: abs(t[1]), reverse=True)[:5]
    top_factors = []
    for fname, val in pairs:
        top_factors.append(
            {
                "feature": _map_name(fname),
                "transformed_feature": fname,
                "value": _safe_value(row, fname, xt_by_name),
                "impact": "increases_risk" if val > 0 else "decreases_risk",
                "shap_value": round(float(val), 6),
            }
        )

    top = top_factors[0] if top_factors else None
    if top:
        direction = "higher" if top["impact"] == "increases_risk" else "lower"
        explanation = (
            f"{top['feature']} pushed the predicted default risk {direction} "
            f"(SHAP {top['shap_value']:+.4f} on log-odds scale)."
        )
    else:
        explanation = "No contributing features available."

    return {
        "default_probability": pred["default_probability"],
        "default_probability_percentage": pred["default_probability_percentage"],
        "risk_category": pred["risk_category"],
        "threshold": threshold,
        "explanation_scale": "log-odds",
        "top_factors": top_factors,
        "explanation": explanation,
        "note": "SHAP explains the model, not causation. Synthetic data; not a real "
                "credit-risk estimate. Decision support only.",
    }


def _safe_value(row, transformed_name, xt_by_name):
    base = _map_name(transformed_name)
    if base in row:
        return row[base]
    # one-hot: return the transformed 0/1 activation value
    return xt_by_name.get(transformed_name)


def global_explanations(sample_size=500):
    """Compute global SHAP, save plots + JSON. Returns ranking list."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    os.makedirs(SHAP_DIR, exist_ok=True)
    model, _ = load_artifacts()
    explainer = get_explainer()

    from sklearn.model_selection import train_test_split

    borrowers = pd.read_csv(os.path.join(DATASETS, "borrowers.csv"))
    apps = pd.read_csv(os.path.join(DATASETS, "loan_applications.csv"))
    df = apps.merge(borrowers, on="borrower_id", how="left")
    X = df[FEATURE_COLUMNS]
    y = df[TARGET].astype(int)
    X_tr, _, _, _ = train_test_split(
        X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y
    )
    sample = X_tr.iloc[:sample_size]
    Xt = model.named_steps["prep"].transform(sample)
    sv = explainer.shap_values(Xt)
    sv = np.asarray(sv)
    if sv.ndim == 3:
        sv = sv[1]

    mean_abs = np.abs(sv).mean(axis=0)
    ranking = sorted(
        [{"feature": _map_name(n), "transformed_feature": n, "mean_abs_shap": float(m)}
         for n, m in zip(_feat_names, mean_abs)],
        key=lambda d: d["mean_abs_shap"],
        reverse=True,
    )
    with open(os.path.join(SHAP_DIR, "global_feature_importance.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "explanation_scale": "log-odds",
                "background": "training data only (200 rows)",
                "sample_size": sample_size,
                "ranking": ranking,
            },
            f,
            indent=2,
        )

    shap.summary_plot(sv, Xt, feature_names=_feat_names, show=False)
    plt.tight_layout()
    plt.savefig(os.path.join(SHAP_DIR, "shap_summary.png"), dpi=120)
    plt.close()

    shap.summary_plot(sv, Xt, feature_names=_feat_names, plot_type="bar", show=False)
    plt.tight_layout()
    plt.savefig(os.path.join(SHAP_DIR, "shap_feature_importance.png"), dpi=120)
    plt.close()

    return ranking


if __name__ == "__main__":
    demo = {
        "monthly_income": 60000, "other_income": 5000, "monthly_expenses": 20000,
        "existing_emi": 5000, "existing_loans": 1, "work_experience": 6,
        "employment_type": "salaried", "requested_amount": 300000,
        "interest_rate": 10, "tenure_months": 24,
        "loan_to_income_ratio": 4.6, "debt_to_income_ratio": 0.18,
    }
    print(json.dumps(explain_default_prediction(demo), indent=2))
    print("=== GLOBAL ===")
    for r in global_explanations()[:5]:
        print(r["feature"], round(r["mean_abs_shap"], 4))