"""Fraud/anomaly detection package (Isolation Forest)."""

from .predict import detect_application_anomalies, detect_transaction_anomalies

__all__ = ["detect_application_anomalies", "detect_transaction_anomalies"]