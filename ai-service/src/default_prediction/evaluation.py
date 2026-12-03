"""Evaluation metrics and plots for default prediction."""

import json
import os
import numpy as np
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import seaborn as sns
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
    confusion_matrix,
    classification_report,
    roc_curve,
    precision_recall_curve,
)


def classification_metrics(y_true, y_prob, threshold):
    y_pred = (np.asarray(y_prob) >= threshold).astype(int)
    return {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, zero_division=0)),
        "f1": float(f1_score(y_true, y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_true, y_prob)),
        "confusion_matrix": confusion_matrix(y_true, y_pred).tolist(),
        "threshold": float(threshold),
    }


def save_plots(y_true, probs, model_name, threshold, importances, feat_names, plots_dir):
    os.makedirs(plots_dir, exist_ok=True)
    sns.set_theme(style="whitegrid")
    y_true = np.asarray(y_true)
    probs = np.asarray(probs)
    y_pred = (probs >= threshold).astype(int)

    fig, ax = plt.subplots()
    sns.heatmap(confusion_matrix(y_true, y_pred), annot=True, fmt="d", cmap="Blues", ax=ax)
    ax.set_xlabel("Predicted")
    ax.set_ylabel("Actual")
    ax.set_title(f"Confusion Matrix — {model_name}")
    fig.tight_layout()
    fig.savefig(os.path.join(plots_dir, "confusion_matrix.png"), dpi=120)
    plt.close(fig)

    fig, ax = plt.subplots()
    fpr, tpr, _ = roc_curve(y_true, probs)
    ax.plot(fpr, tpr, label=f"{model_name} (AUC={roc_auc_score(y_true, probs):.3f})")
    ax.plot([0, 1], [0, 1], "k--")
    ax.set_xlabel("False Positive Rate")
    ax.set_ylabel("True Positive Rate")
    ax.set_title("ROC Curve")
    ax.legend()
    fig.tight_layout()
    fig.savefig(os.path.join(plots_dir, "roc_curve.png"), dpi=120)
    plt.close(fig)

    fig, ax = plt.subplots()
    prec, rec, _ = precision_recall_curve(y_true, probs)
    ax.plot(rec, prec, label=model_name)
    ax.set_xlabel("Recall")
    ax.set_ylabel("Precision")
    ax.set_title("Precision-Recall Curve")
    ax.legend()
    fig.tight_layout()
    fig.savefig(os.path.join(plots_dir, "precision_recall_curve.png"), dpi=120)
    plt.close(fig)

    if importances is not None:
        order = np.argsort(importances)[::-1]
        fig, ax = plt.subplots()
        sns.barplot(x=importances[order], y=np.array(feat_names)[order], ax=ax)
        ax.set_title("Random Forest Feature Importance")
        fig.tight_layout()
        fig.savefig(os.path.join(plots_dir, "feature_importance.png"), dpi=120)
        plt.close(fig)


def save_comparison(results, plots_dir):
    os.makedirs(plots_dir, exist_ok=True)
    names = list(results.keys())
    f1s = [results[n]["f1"] for n in names]
    aucs = [results[n]["roc_auc"] for n in names]
    x = np.arange(len(names))
    fig, ax = plt.subplots()
    ax.bar(x - 0.2, f1s, 0.4, label="F1")
    ax.bar(x + 0.2, aucs, 0.4, label="ROC-AUC")
    ax.set_xticks(x)
    ax.set_xticklabels(names)
    ax.set_ylim(0, 1)
    ax.set_title("Model Performance Comparison")
    ax.legend()
    fig.tight_layout()
    fig.savefig(os.path.join(plots_dir, "model_comparison.png"), dpi=120)
    plt.close(fig)


def dump_metrics(path, payload):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)