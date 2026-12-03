"""Train affordability models, evaluate, and persist artifacts."""

import os
import sys
import json
import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.pipeline import Pipeline

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from src.affordability.rules import rule_target, MAX_DTI
from src.affordability.preprocessing import build_pipeline, FEATURE_COLUMNS
from src.affordability.evaluation import metrics, save_plots, dump_metrics

SEED = 42
BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DATASETS = os.path.join(BASE, "datasets")
MODELS = os.path.join(BASE, "models")
PLOTS = os.path.join(BASE, "evaluation", "plots")
METRICS_PATH = os.path.join(BASE, "evaluation", "affordability_metrics.json")


def load_data():
    borrowers = pd.read_csv(os.path.join(DATASETS, "borrowers.csv"))
    apps = pd.read_csv(os.path.join(DATASETS, "loan_applications.csv"))
    df = apps.merge(borrowers, on="borrower_id", how="left")
    total_income = df["monthly_income"] + df["other_income"]
    df["target_affordable"] = [
        rule_target(ti, ee, r, n, MAX_DTI)
        for ti, ee, r, n in zip(
            total_income, df["existing_emi"], df["interest_rate"], df["tenure_months"]
        )
    ]
    return df


def main():
    os.makedirs(MODELS, exist_ok=True)
    df = load_data()

    X = df[FEATURE_COLUMNS]
    y = df["target_affordable"].astype(float)

    X_tr, X_te, y_tr, y_te = train_test_split(
        X, y, test_size=0.2, random_state=SEED
    )

    models = {
        "linear_regression": Pipeline(
            steps=[("prep", build_pipeline()), ("model", LinearRegression())]
        ),
        "random_forest": Pipeline(
            steps=[
                ("prep", build_pipeline()),
                ("model", RandomForestRegressor(n_estimators=200, random_state=SEED, n_jobs=-1)),
            ]
        ),
    }

    results = {}
    fitted = {}
    for name, pipe in models.items():
        cv = cross_val_score(pipe, X_tr, y_tr, cv=3, scoring="r2", n_jobs=-1)
        pipe.fit(X_tr, y_tr)
        pred = pipe.predict(X_te)
        results[name] = {**metrics(y_te, pred), "cv_r2_mean": float(cv.mean())}
        fitted[name] = (pipe, pred)

    # Rule-based baseline (exact by construction, reported honestly).
    baseline_pred = np.array(
        [
            rule_target(ti, ee, r, n, MAX_DTI)
            for ti, ee, r, n in zip(
                X_te["monthly_income"] + X_te["other_income"],
                X_te["existing_emi"],
                X_te["interest_rate"],
                X_te["tenure_months"],
            )
        ]
    )
    results["rule_baseline"] = metrics(y_te, baseline_pred)

    best_name = min(
        ["linear_regression", "random_forest"],
        key=lambda k: results[k]["rmse"],
    )
    best_pipe, best_pred = fitted[best_name]

    # Feature names + importances (Random Forest).
    prep = fitted["random_forest"][0].named_steps["prep"]
    try:
        feat_names = list(prep.get_feature_names_out())
    except Exception:
        feat_names = FEATURE_COLUMNS
    rf_importances = fitted["random_forest"][0].named_steps["model"].feature_importances_

    save_plots(
        y_te, best_pred, feat_names, rf_importances, baseline_pred, PLOTS
    )

    # Persist artifacts.
    joblib.dump(best_pipe, os.path.join(MODELS, "affordability_model.joblib"))
    config = {
        "best_model": best_name,
        "seed": SEED,
        "max_dti": MAX_DTI,
        "features": FEATURE_COLUMNS,
        "metrics": results,
        "target": "rule-generated synthetic maximum affordable principal",
    }
    with open(os.path.join(MODELS, "affordability_config.json"), "w", encoding="utf-8") as f:
        json.dump(config, f, indent=2)
    dump_metrics(METRICS_PATH, config)

    print(json.dumps(config, indent=2))


if __name__ == "__main__":
    main()