"""Train default prediction models, select threshold, evaluate, persist artifacts."""

import os
import sys
import json
import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split, cross_val_score, cross_val_predict, StratifiedKFold
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.pipeline import Pipeline

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from src.default_prediction.config import (
    RANDOM_STATE,
    TEST_SIZE,
    TARGET,
    FEATURE_COLUMNS,
    RISK_CATEGORIES,
)
from src.default_prediction.preprocessing import build_pipeline
from src.default_prediction.evaluation import (
    classification_metrics,
    save_plots,
    save_comparison,
    dump_metrics,
)

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DATASETS = os.path.join(BASE, "datasets")
MODELS = os.path.join(BASE, "models", "default_prediction")
PLOTS = os.path.join(BASE, "evaluation", "plots", "default_prediction")
METRICS_PATH = os.path.join(BASE, "evaluation", "default_prediction_metrics.json")


def load_data():
    borrowers = pd.read_csv(os.path.join(DATASETS, "borrowers.csv"))
    apps = pd.read_csv(os.path.join(DATASETS, "loan_applications.csv"))
    # Join on borrower_id; target `defaulted` comes from loan_applications (application-time label).
    df = apps.merge(borrowers, on="borrower_id", how="left")
    return df


def choose_threshold(y_true, probs):
    """Pick threshold maximizing F1 on out-of-fold validation predictions."""
    best_t, best_f1 = 0.5, -1.0
    for t in np.linspace(0.05, 0.95, 19):
        pred = (probs >= t).astype(int)
        from sklearn.metrics import f1_score
        f1 = f1_score(y_true, pred, zero_division=0)
        if f1 > best_f1:
            best_f1, best_t = f1, float(t)
    return best_t


def main():
    os.makedirs(MODELS, exist_ok=True)
    df = load_data()

    X = df[FEATURE_COLUMNS]
    y = df[TARGET].astype(int)

    X_tr, X_te, y_tr, y_te = train_test_split(
        X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y
    )

    models = {
        "logistic_regression": Pipeline(
            steps=[
                ("prep", build_pipeline()),
                ("model", LogisticRegression(max_iter=1000, class_weight="balanced", random_state=RANDOM_STATE)),
            ]
        ),
        "random_forest": Pipeline(
            steps=[
                ("prep", build_pipeline()),
                ("model", RandomForestClassifier(
                    n_estimators=300, class_weight="balanced", random_state=RANDOM_STATE, n_jobs=-1
                )),
            ]
        ),
    }

    cv = StratifiedKFold(n_splits=3, shuffle=True, random_state=RANDOM_STATE)
    results = {}
    fitted = {}
    oof = {}
    for name, pipe in models.items():
        cv_auc = cross_val_score(pipe, X_tr, y_tr, cv=cv, scoring="roc_auc", n_jobs=-1)
        pipe.fit(X_tr, y_tr)
        prob = pipe.predict_proba(X_te)[:, 1]
        oof[name] = cross_val_predict(pipe, X_tr, y_tr, cv=cv, method="predict_proba", n_jobs=-1)[:, 1]
        fitted[name] = (pipe, prob)
        results[name] = {"cv_roc_auc_mean": float(cv_auc.mean()), "cv_roc_auc_std": float(cv_auc.std())}

    # Threshold selected on validation (out-of-fold) for each model.
    thresholds = {name: choose_threshold(y_tr, oof[name]) for name in models}

    for name, (pipe, prob) in fitted.items():
        results[name].update(classification_metrics(y_te, prob, thresholds[name]))

    # Select best model by ROC-AUC on the untouched test set.
    best_name = max(models.keys(), key=lambda k: results[k]["roc_auc"])
    best_pipe, best_prob = fitted[best_name]
    best_threshold = thresholds[best_name]

    # Feature names + RF importances.
    prep = fitted["random_forest"][0].named_steps["prep"]
    try:
        feat_names = list(prep.get_feature_names_out())
    except Exception:
        feat_names = FEATURE_COLUMNS
    rf_imp = fitted["random_forest"][0].named_steps["model"].feature_importances_

    save_plots(y_te, best_prob, best_name, best_threshold, rf_imp, feat_names, PLOTS)
    save_comparison(results, PLOTS)

    joblib.dump(best_pipe, os.path.join(MODELS, "default_model.joblib"))
    config = {
        "selected_model": best_name,
        "threshold": best_threshold,
        "risk_categories": RISK_CATEGORIES,
        "features": FEATURE_COLUMNS,
        "target": TARGET,
        "random_state": RANDOM_STATE,
        "test_size": TEST_SIZE,
        "metrics": results,
    }
    with open(os.path.join(MODELS, "default_config.json"), "w", encoding="utf-8") as f:
        json.dump(config, f, indent=2)
    dump_metrics(METRICS_PATH, config)

    print(json.dumps(config, indent=2))


if __name__ == "__main__":
    main()