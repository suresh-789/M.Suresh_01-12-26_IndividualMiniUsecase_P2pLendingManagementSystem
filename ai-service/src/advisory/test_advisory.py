"""Tests for the AI advisory functions (Step 8.8).

Run: python src/advisory/test_advisory.py
"""

import os
import sys

# Disable the LLM for deterministic, fast tests (advisory numbers are the source of truth).
os.environ["GEMINI_API_KEY"] = ""
os.environ["OPENAI_API_KEY"] = ""

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from src.advisory.service import borrower_advice, lender_verdict, admin_verdict, calc_emi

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


FIN = {"monthly_income": 50000, "other_income": 10000, "monthly_expenses": 20000,
       "existing_emi": 0, "existing_loans": 0, "work_experience": 2, "employment_type": "salaried"}

# EMI sanity
emi, ti, tr = calc_emi(200000, 10, 15)
check("emi positive", emi > 0)
check("total repayment = emi*n", abs(tr - emi * 15) < 1)

# Borrower advice
b = borrower_advice(FIN, 200000, 10, 15)
check("borrower chosen present", "chosen" in b and "recommended" in b)
check("acceptance in range", 0 <= b["chosen"]["acceptance_probability"] <= 100)
check("recommended affordable", b["recommended"]["affordable"] is True)
check("rationale mentions acceptance", "acceptance" in b["rationale"].lower())

# High requested -> lower acceptance / unaffordable
b2 = borrower_advice(FIN, 500000, 10, 12)
check("large loan less affordable", b2["chosen"]["affordable"] is False or b2["chosen"]["acceptance_probability"] < b["chosen"]["acceptance_probability"])

# Missing financial -> safe
b3 = borrower_advice(None, 100000, 10, 12)
check("missing fin safe", "chosen" in b3)

# Lender verdict: no budget -> SKIP
lv = lender_verdict({"remaining_budget": 0, "max_investment": 5000000, "min_investment": 10000},
                    {"requested_amount": 100000, "remaining_amount": 100000, "interest_rate": 10, "tenure_months": 12}, FIN)
check("no budget skip", lv["decision"] == "SKIP", lv)

# Lender verdict: healthy -> INVEST
lv2 = lender_verdict({"remaining_budget": 500000, "max_investment": 5000000, "min_investment": 10000},
                     {"requested_amount": 100000, "remaining_amount": 100000, "interest_rate": 10, "tenure_months": 24}, FIN)
check("healthy invest", lv2["decision"] == "INVEST", lv2)
check("suggested<=remaining budget", lv2["suggested_amount"] <= 500000)
check("suggested<=remaining loan", lv2["suggested_amount"] <= 100000)

# Admin verdict: missing profile -> ADDITIONAL_INFO
av = admin_verdict({"requested_amount": 100000, "interest_rate": 10, "tenure_months": 12}, None)
check("admin missing -> additional", av["recommendation"] == "ADDITIONAL_INFO", av)

# Admin verdict: healthy -> APPROVE
av2 = admin_verdict({"requested_amount": 100000, "interest_rate": 10, "tenure_months": 24}, FIN)
check("admin healthy approve", av2["recommendation"] == "APPROVE", av2)

# Admin verdict: huge loan -> REJECT
av3 = admin_verdict({"requested_amount": 5000000, "interest_rate": 10, "tenure_months": 12}, FIN)
check("admin huge reject", av3["recommendation"] == "REJECT", av3)
check("admin reject has reasons", len(av3["reasons"]) > 0)

print(f"\n{PASS} passed, {FAIL} failed")
sys.exit(1 if FAIL else 0)