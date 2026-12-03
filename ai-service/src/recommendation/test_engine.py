"""Tests for the lender recommendation engine (Step 8.6).

Run: python src/recommendation/test_engine.py
Exits non-zero on failure.
"""

import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from src.recommendation.engine import recommend_loans_for_lender

PASS = 0
FAIL = 0


def check(name, cond, detail=""):
    global PASS, FAIL
    if cond:
        PASS += 1
        print(f"PASS  {name}")
    else:
        FAIL += 1
        print(f"FAIL  {name}  {detail}")


def base_loan(**over):
    loan = {
        "application_id": "APP1",
        "requested_amount": 200000,
        "interest_rate": 10,
        "tenure_months": 24,
        "funded_amount": 0,
        "remaining_amount": 200000,
        "funding_status": "NOT_FUNDED",
        "status": "APPROVED",
        "repayment_status": "PENDING",
        "monthly_income": 60000,
        "other_income": 5000,
        "monthly_expenses": 20000,
        "existing_emi": 5000,
        "existing_loans": 1,
        "work_experience": 6,
        "employment_type": "salaried",
        "loan_to_income_ratio": 3.3,
        "debt_to_income_ratio": 0.18,
    }
    loan.update(over)
    return loan


def strong_lender():
    return {
        "available_budget": 500000,
        "min_investment": 10000,
        "max_investment": 300000,
        "preferred_duration": 24,
        "risk_level": "low",
        "expected_return": "9",
    }


# 1. Strong lender match
recs = recommend_loans_for_lender(strong_lender(), [base_loan()])
check("strong match returns one", len(recs) == 1, str(recs))
check("strong match score high", recs and recs[0]["match_score"] >= 90, str(recs and recs[0]["match_score"]))
check("strong match recommended<=remaining", recs and recs[0]["recommended_investment"] <= 200000)

# 2. Poor lender match (high expected return, long duration, high risk pref vs low default)
poor_lender = {
    "available_budget": 500000,
    "min_investment": 10000,
    "max_investment": 300000,
    "preferred_duration": 60,
    "risk_level": "high",
    "expected_return": "40",
}
recs = recommend_loans_for_lender(poor_lender, [base_loan()])
check("poor match lower score", recs and recs[0]["match_score"] < 60, str(recs and recs[0]["match_score"]))

# 3. Risk preference mismatch (lender high risk, loan low default prob)
recs = recommend_loans_for_lender(poor_lender, [base_loan()])
check("risk mismatch lowers risk_match", recs and recs[0]["risk_match"] < 100, str(recs and recs[0]["risk_match"]))

# 4. Tenure mismatch
ten_lender = strong_lender()
ten_lender["preferred_duration"] = 6
recs = recommend_loans_for_lender(ten_lender, [base_loan(tenure_months=60)])
check("tenure mismatch lowers tenure_match", recs and recs[0]["tenure_match"] < 100, str(recs and recs[0]["tenure_match"]))

# 5. Budget too low (below min investment) -> no eligible
low_budget = strong_lender()
low_budget["available_budget"] = 5000  # below min 10000
recs = recommend_loans_for_lender(low_budget, [base_loan()])
check("budget too low -> empty", recs == [], str(recs))

# 6. Remaining funding below minimum investment -> excluded
low_rem = strong_lender()
low_rem["min_investment"] = 50000
recs = recommend_loans_for_lender(low_rem, [base_loan(remaining_amount=20000, funded_amount=180000)])
check("remaining below min -> excluded", recs == [], str(recs))

# 7. Fully funded application -> excluded
recs = recommend_loans_for_lender(strong_lender(), [base_loan(funded_amount=200000, remaining_amount=0, funding_status="FULLY_FUNDED")])
check("fully funded -> excluded", recs == [], str(recs))

# 8. Pending / rejected -> excluded
recs = recommend_loans_for_lender(strong_lender(), [base_loan(status="PENDING")])
check("pending -> excluded", recs == [], str(recs))
recs = recommend_loans_for_lender(strong_lender(), [base_loan(status="REJECTED")])
check("rejected -> excluded", recs == [], str(recs))
recs = recommend_loans_for_lender(strong_lender(), [base_loan(repayment_status="COMPLETED")])
check("completed -> excluded", recs == [], str(recs))

# 9. Missing lender preferences -> safe handling, still returns (neutral scores)
recs = recommend_loans_for_lender({}, [base_loan()])
check("missing prefs -> returns with neutral", len(recs) == 1 and recs[0]["match_score"] == 50.0, str(recs))

# 10. No eligible loans -> clear empty
recs = recommend_loans_for_lender(strong_lender(), [])
check("no loans -> empty", recs == [], str(recs))

# 11. Multiple recommendations sorted by match score desc
loans = [
    base_loan(application_id="BEST", interest_rate=10, tenure_months=24),
    base_loan(application_id="WORST", interest_rate=11, tenure_months=60),
    base_loan(application_id="MID", interest_rate=12, tenure_months=36),
]
recs = recommend_loans_for_lender(strong_lender(), loans)
scores = [r["match_score"] for r in recs]
check("multiple sorted desc", scores == sorted(scores, reverse=True), str(scores))
check("multiple count", len(recs) == 3, str(len(recs)))
check("no duplicate app ids", len({r["application_id"] for r in recs}) == len(recs))

# 12. Recommendation amount never exceeds budget or remaining funding
lp = strong_lender()
lp["available_budget"] = 120000
recs = recommend_loans_for_lender(lp, [base_loan(requested_amount=200000, remaining_amount=200000)])
check("amount<=budget", recs and recs[0]["recommended_investment"] <= 120000, str(recs and recs[0]["recommended_investment"]))
lp2 = strong_lender()
recs = recommend_loans_for_lender(lp2, [base_loan(requested_amount=200000, remaining_amount=30000, funded_amount=170000, funding_status="PARTIALLY_FUNDED")])
check("amount<=remaining", recs and recs[0]["recommended_investment"] <= 30000, str(recs and recs[0]["recommended_investment"]))
lp3 = strong_lender()
lp3["max_investment"] = 25000
recs = recommend_loans_for_lender(lp3, [base_loan()])
check("amount<=max_investment", recs and recs[0]["recommended_investment"] <= 25000, str(recs and recs[0]["recommended_investment"]))

# Output contract fields present
recs = recommend_loans_for_lender(strong_lender(), [base_loan()])
required = {
    "application_id", "recommended_investment", "match_score", "budget_match",
    "investment_range_match", "tenure_match", "risk_match", "expected_return_match",
    "predicted_default_probability", "funding_status", "explanation",
}
check("output has all required fields", recs and required.issubset(recs[0].keys()), str(recs and set(recs[0].keys())))

print(f"\n{PASS} passed, {FAIL} failed")
sys.exit(1 if FAIL else 0)