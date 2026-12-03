"""Configuration for the default prediction model."""

RANDOM_STATE = 42
TEST_SIZE = 0.2

TARGET = "defaulted"

NUMERIC_FEATURES = [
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

CATEGORICAL_FEATURES = ["employment_type"]

FEATURE_COLUMNS = NUMERIC_FEATURES + CATEGORICAL_FEATURES

# Risk-category thresholds on default probability (configurable, not guarantees).
RISK_CATEGORIES = [
    {"name": "LOW", "min": 0.0, "max": 0.30},
    {"name": "MEDIUM", "min": 0.30, "max": 0.60},
    {"name": "HIGH", "min": 0.60, "max": 1.01},
]

# Decision threshold is selected on validation data during training and stored.
DEFAULT_THRESHOLD = 0.5