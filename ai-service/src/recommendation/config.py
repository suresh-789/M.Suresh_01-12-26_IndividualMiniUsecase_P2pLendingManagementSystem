"""Configuration for the lender recommendation engine (content-based, weighted)."""

# Weights must total 1.0.
WEIGHTS = {
    "budget": 0.25,
    "range": 0.20,
    "tenure": 0.15,
    "risk": 0.25,
    "return": 0.15,
}

# Default-probability bands used ONLY to compare with the lender's risk preference.
# (Not a borrower risk classification; derived from the existing default model output.)
DEFAULT_PROB_BANDS = [
    {"name": "low", "min": 0.0, "max": 0.30},
    {"name": "medium", "min": 0.30, "max": 0.60},
    {"name": "high", "min": 0.60, "max": 1.01},
]

RISK_PREFERENCE_ORDER = {"low": 0, "medium": 1, "high": 2}