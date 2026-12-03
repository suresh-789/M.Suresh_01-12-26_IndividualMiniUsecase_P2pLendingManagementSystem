"""Configuration for fraud/anomaly detection (Isolation Forest)."""

RANDOM_STATE = 42
TEST_SIZE = 0.2
CONTAMINATION = 0.03  # configurable; matches synthetic anomaly proportion

# Application-time features (no defaulted, ids, outcomes, is_synthetic).
APP_NUMERIC = [
    "monthly_income",
    "other_income",
    "monthly_expenses",
    "existing_emi",
    "existing_loans",
    "work_experience",
    "requested_amount",
    "interest_rate",
    "tenure_months",
    "loan_to_income_ratio",
    "debt_to_income_ratio",
]
APP_CATEGORICAL = ["employment_type"]
APP_FEATURES = APP_NUMERIC + APP_CATEGORICAL

# Transaction features (no ids, is_anomaly label, is_synthetic).
TX_NUMERIC = ["amount", "dayofweek", "day", "month"]
TX_CATEGORICAL = ["transaction_type", "transaction_frequency", "transaction_status"]
TX_FEATURES = TX_NUMERIC + TX_CATEGORICAL

# Risk-category thresholds on the anomaly score (higher = more anomalous).
RISK_THRESHOLDS = {"medium": 50.0, "high": 90.0}  # percentiles of training anomaly score