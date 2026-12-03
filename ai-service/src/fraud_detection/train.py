"""Train Isolation Forest models for applications and transactions; evaluate."""

import os
import sys
import json
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.model_selection import train_test_split
from sklearn.metrics import (
    confusion_matrix,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
)

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from src.fraud_detection.config import (
    RANDOM_STATE,
    TEST_SIZE,
    CONTAMINATION,
    APP_FEATURES,
    TX_FEATURES,
)
from src.fraud_detection.preprocessing import build_app_pipeline, build_tx_pipeline

BASE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DATASETS = os.path.join(BASE, "datasets")
MODELS = os.path.join(BASE, "models", "fraud_detection")
METRICS = os.path.join(BASE, "evaluation", "fraud_detection", "metrics.json")
PLOTS = os.path.join(BASE, "evaluation", "fraud_detection", "plots")


def load_apps():
    b = pd.read_csv(os.path.join(DATASETS, "borrowers.csv"))
    a = pd.read_csv(os.path.join(DATASETS, "loan_applications.csv"))
    return a.merge(b, on="borrower_id", how="left")


def load_tx():
    t = pd.read_csv(os.path.join(DATASETS, "transactions.csv"))
    dt = pd.to_datetime(t["transaction_date"], errors="coerce")
    t = t.copy()
    t["dayofweek"] = dt.dt.dayofweek
    t["day"] = dt.dt.day
    t["month"] = dt.dt.month
    return t


def eval_labels(y_true, preds, scores):
    return {
        "confusion_matrix": confusion_matrix(y_true, preds).tolist(),
        "precision": float(precision_score(y_true, preds, zero_division=0)),
        "recall": float(recall_score(y_true, preds, zero_division=0)),
        "f1": float(f1_score(y_true, preds, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_true, scores)),
        "anomaly_rate": float(np.mean(preds)),
        "false_positive_rate": float(
            np.sum((preds == 1) & (y_true == 0)) / max(np.sum(y_true == 0), 1)
        ),
    }


def train_one(X, y, build, name):
    X_tr, X_te, y_tr, y_te = train_test_split(
        X, y, test_size=TEST_SIZE, random_state=RANDOM_STATE, stratify=y
    )
    prep = build()
    Xt = prep.fit_transform(X_tr)
    model = IsolationForest(
        n_estimators=200, contamination=CONTAMINATION, random_state=RANDOM_STATE
    )
    model.fit(Xt)

    Xt_te = prep.transform(X_te)
    # anomaly score: higher = more anomalous
    score_te = -model.decision_function(Xt_te)
    pred_te = (model.predict(Xt_te) == -1).astype(int)
    metrics = eval_labels(y_te, pred_te, score_te)

    # training score distribution for risk thresholds
    score_tr = -model.decision_function(Xt)
    p50, p90 = np.percentile(score_tr, [50, 90])

    joblib.dump(model, os.path.join(MODELS, f"{name}_model.joblib"))
    joblib.dump(prep, os.path.join(MODELS, f"{name}_preprocessor.joblib"))

    # Plots for the labeled (transaction) model.
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import seaborn as sns
    from sklearn.metrics import roc_curve

    os.makedirs(PLOTS, exist_ok=True)
    fig, ax = plt.subplots()
    sns.heatmap(confusion_matrix(y_te, pred_te), annot=True, fmt="d", cmap="Blues", ax=ax)
    ax.set_xlabel("Predicted"); ax.set_ylabel("Actual")
    ax.set_title(f"Confusion Matrix — {name}")
    fig.tight_layout(); fig.savefig(os.path.join(PLOTS, f"{name}_confusion_matrix.png"), dpi=120); plt.close(fig)

    fpr, tpr, _ = roc_curve(y_te, score_te)
    fig, ax = plt.subplots()
    ax.plot(fpr, tpr, label=f"AUC={roc_auc_score(y_te, score_te):.3f}")
    ax.plot([0, 1], [0, 1], "k--")
    ax.set_xlabel("False Positive Rate"); ax.set_ylabel("True Positive Rate")
    ax.set_title(f"ROC — {name}"); ax.legend()
    fig.tight_layout(); fig.savefig(os.path.join(PLOTS, f"{name}_roc.png"), dpi=120); plt.close(fig)

    return metrics, {"p50": float(p50), "p90": float(p90)}


def main():
    os.makedirs(MODELS, exist_ok=True)
    os.makedirs(PLOTS, exist_ok=True)

    apps = load_apps()
    tx = load_tx()

    # Applications have no is_anomaly label; train unsupervised on all rows.
    app_prep = build_app_pipeline()
    Xa = app_prep.fit_transform(apps[APP_FEATURES])
    app_model = IsolationForest(n_estimators=200, contamination=CONTAMINATION, random_state=RANDOM_STATE)
    app_model.fit(Xa)
    joblib.dump(app_model, os.path.join(MODELS, "application_model.joblib"))
    joblib.dump(app_prep, os.path.join(MODELS, "application_preprocessor.joblib"))
    app_score = -app_model.decision_function(Xa)
    app_thr = {"p50": float(np.percentile(app_score, 50)), "p90": float(np.percentile(app_score, 90))}

    # Transactions: labeled is_anomaly used ONLY for evaluation.
    tx_metrics, tx_thr = train_one(tx[TX_FEATURES], tx["is_anomaly"].astype(int), build_tx_pipeline, "transaction")

    config = {
        "algorithm": "IsolationForest",
        "contamination": CONTAMINATION,
        "random_state": RANDOM_STATE,
        "app_features": APP_FEATURES,
        "tx_features": TX_FEATURES,
        "application_risk_thresholds": app_thr,
        "transaction_risk_thresholds": tx_thr,
        "transaction_metrics": tx_metrics,
        "note": "Application model is unsupervised (no is_anomaly labels). "
                "Transaction metrics evaluated against synthetic is_anomaly labels.",
    }
    os.makedirs(os.path.dirname(METRICS), exist_ok=True)
    with open(METRICS, "w", encoding="utf-8") as f:
        json.dump(config, f, indent=2)
    print(json.dumps(config, indent=2))


if __name__ == "__main__":
    main()