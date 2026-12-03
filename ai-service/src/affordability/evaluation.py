"""Evaluation metrics and plots."""

import json
import os
import numpy as np
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import seaborn as sns
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score


def metrics(y_true, y_pred):
    y_true = np.asarray(y_true, dtype=float)
    y_pred = np.asarray(y_pred, dtype=float)
    return {
        "mae": float(mean_absolute_error(y_true, y_pred)),
        "rmse": float(np.sqrt(mean_squared_error(y_true, y_pred))),
        "r2": float(r2_score(y_true, y_pred)),
    }


def save_plots(y_true, y_pred, feature_names, importances, baseline_pred, plots_dir, prefix="affordability"):
    os.makedirs(plots_dir, exist_ok=True)
    sns.set_theme(style="whitegrid")
    y_true = np.asarray(y_true, dtype=float)
    y_pred = np.asarray(y_pred, dtype=float)

    fig, ax = plt.subplots()
    ax.scatter(y_true, y_pred, s=8, alpha=0.3)
    lim = [min(y_true.min(), y_pred.min()), max(y_true.max(), y_pred.max())]
    ax.plot(lim, lim, "r--")
    ax.set_xlabel("Actual affordable amount")
    ax.set_ylabel("Predicted affordable amount")
    ax.set_title("Actual vs Predicted")
    fig.tight_layout()
    fig.savefig(os.path.join(plots_dir, f"{prefix}_actual_vs_pred.png"), dpi=120)
    plt.close(fig)

    fig, ax = plt.subplots()
    sns.histplot(y_pred - y_true, bins=50, kde=True, ax=ax)
    ax.set_xlabel("Residual")
    ax.set_title("Residual Distribution")
    fig.tight_layout()
    fig.savefig(os.path.join(plots_dir, f"{prefix}_residuals.png"), dpi=120)
    plt.close(fig)

    if importances is not None:
        order = np.argsort(importances)[::-1]
        fig, ax = plt.subplots()
        sns.barplot(x=importances[order], y=np.array(feature_names)[order], ax=ax)
        ax.set_title("Random Forest Feature Importance")
        fig.tight_layout()
        fig.savefig(os.path.join(plots_dir, f"{prefix}_feature_importance.png"), dpi=120)
        plt.close(fig)

    fig, ax = plt.subplots()
    sns.histplot(baseline_pred - y_true, bins=50, kde=True, ax=ax, color="orange")
    ax.set_xlabel("Rule baseline residual")
    ax.set_title("Rule-based Baseline Residuals")
    fig.tight_layout()
    fig.savefig(os.path.join(plots_dir, f"{prefix}_baseline_residuals.png"), dpi=120)
    plt.close(fig)


def dump_metrics(path, payload):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)