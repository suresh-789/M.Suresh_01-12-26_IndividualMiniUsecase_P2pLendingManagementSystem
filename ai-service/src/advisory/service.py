"""AI advisory functions for Step 8.8.

Three role-scoped advisory helpers. They reuse the existing default prediction and
affordability models (no retraining) and produce transparent, clearly-labelled
estimates. None of them approve/reject loans or move money; they only advise a human.

Acceptance probability is a heuristic derived from the default model + affordability,
NOT a guarantee of approval.
"""

import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

try:
    from src.default_prediction.predict import predict_default
except Exception:
    predict_default = None

try:
    from src.affordability.predict import predict_affordable
except Exception:
    predict_affordable = None

# Reuse the configured LLM (Gemini/OpenAI) from the chat module for natural-language
# summaries. The ML numbers below remain the source of truth; the LLM only explains them.
try:
    from src.chat.service import _llm_answer as _llm_answer, _llm_configured as _llm_configured
except Exception:
    _llm_answer = None

    def _llm_configured():
        return False


def _maybe_llm(kind, result, extra=None):
    """Attach a Gemini/LLM natural-language summary to a deterministic advisory."""
    result = dict(result)
    result["llm_generated"] = False
    result["summary"] = None
    if _llm_answer is None or not _llm_configured():
        return result
    try:
        ctx = {"advisory": result}
        if extra:
            ctx.update(extra)
        prompt = (
            "Write a concise (2-3 sentence) recommendation/explanation for the user based only on the "
            "provided context numbers. Do not invent data, do not guarantee approval, returns, or safety."
        )
        result["summary"] = _llm_answer(kind, prompt, ctx, [])
        result["llm_generated"] = True
    except Exception:
        result["llm_generated"] = False
    return result


def _num(v, default=0.0):
    try:
        if v is None:
            return default
        return float(v)
    except (TypeError, ValueError):
        return default


def calc_emi(principal, annual_rate, months):
    p = _num(principal)
    n = _num(months)
    r = _num(annual_rate) / 12.0 / 100.0
    if p <= 0 or n <= 0:
        return 0.0, 0.0, 0.0
    if r == 0:
        emi = p / n
        return emi, 0.0, p
    factor = (1 + r) ** n
    emi = (p * r * factor) / (factor - 1)
    total = emi * n
    return emi, total - p, total


def _default_prob(fin, requested, rate, tenure):
    if predict_default is None or not fin:
        return None
    try:
        row = dict(fin)
        row.update({
            "requested_amount": requested,
            "interest_rate": rate,
            "tenure_months": tenure,
            "loan_to_income_ratio": fin.get("loan_to_income_ratio"),
            "debt_to_income_ratio": fin.get("debt_to_income_ratio"),
        })
        return predict_default(row).get("default_probability")
    except Exception:
        return None


def _acceptance(prob, affordable):
    """Heuristic acceptance % in [1,99]. NOT a guarantee."""
    if prob is None:
        base = 70.0
    else:
        base = (1.0 - prob) * 100.0
    if not affordable:
        base *= 0.6
    return round(max(1.0, min(99.0, base)), 1)


def _label(acc):
    if acc >= 70:
        return "HIGH"
    if acc >= 40:
        return "MEDIUM"
    return "LOW"


def _option(fin, requested, rate, tenure):
    emi, total_interest, total_repay = calc_emi(requested, rate, tenure)
    income = _num(fin.get("monthly_income")) + _num(fin.get("other_income"))
    expenses = _num(fin.get("monthly_expenses"))
    existing_emi = _num(fin.get("existing_emi"))
    dti = ((existing_emi + emi) / income * 100.0) if income > 0 else 0.0
    remaining = income - expenses - existing_emi - emi
    affordable = dti <= 35.0 and remaining >= 0
    prob = _default_prob(fin, requested, rate, tenure)
    acc = _acceptance(prob, affordable)
    return {
        "requested_amount": round(requested, 2),
        "tenure_months": int(tenure),
        "monthly_emi": round(emi, 2),
        "total_interest": round(total_interest, 2),
        "total_repayment": round(total_repay, 2),
        "dti_ratio": round(dti, 1),
        "remaining_monthly_money": round(remaining, 2),
        "affordable": affordable,
        "default_probability": None if prob is None else round(prob, 4),
        "acceptance_probability": acc,
        "acceptance_label": _label(acc),
    }


def borrower_advice(fin, requested_amount, interest_rate, tenure_months):
    fin = fin or {}
    requested = _num(requested_amount)
    rate = _num(interest_rate)
    tenure = _num(tenure_months, 12)

    chosen = _option(fin, requested, rate, tenure)

    # Search for a better (higher-acceptance) affordable option.
    best = chosen
    best_acc = chosen["acceptance_probability"]
    for t in (12, 24, 36, 48, 60):
        for scale in (1.0, 0.85, 0.7, 0.55):
            amt = round(requested * scale, 2)
            if amt <= 0:
                continue
            opt = _option(fin, amt, rate, t)
            if opt["acceptance_probability"] > best_acc:
                best, best_acc = opt, opt["acceptance_probability"]

    recommended = best
    rationale = (
        "Your selected option has an estimated acceptance of "
        f"{chosen['acceptance_probability']}% ({chosen['acceptance_label']}). "
        "The AI-recommended option has an estimated acceptance of "
        f"{recommended['acceptance_probability']}% ({recommended['acceptance_label']})."
    )
    if recommended is chosen:
        rationale += " Your selection is already the strongest option among those evaluated."
    else:
        rationale += (
            f" Consider {recommended['requested_amount']} over {recommended['tenure_months']} months "
            "to improve affordability."
        )

    return _maybe_llm("borrower", {
        "chosen": chosen,
        "recommended": recommended,
        "rationale": rationale,
        "disclaimer": "Acceptance probability is an estimate from a synthetic model, not a guarantee of approval.",
    })


def lender_verdict(portfolio, loan, fin):
    portfolio = portfolio or {}
    loan = loan or {}
    fin = fin or {}
    remaining_budget = _num(portfolio.get("remaining_budget"))
    max_inv = _num(portfolio.get("max_investment"), 5000000)
    min_inv = _num(portfolio.get("min_investment"), 0)
    remaining_loan = _num(loan.get("remaining_amount"))
    rate = _num(loan.get("interest_rate"))
    tenure = _num(loan.get("tenure_months"), 12)
    requested = _num(loan.get("requested_amount"))

    prob = _default_prob(fin, requested, rate, tenure)
    income = _num(fin.get("monthly_income")) + _num(fin.get("other_income"))
    existing_emi = _num(fin.get("existing_emi"))
    emi, _, _ = calc_emi(requested, rate, tenure)
    dti = ((existing_emi + emi) / income * 100.0) if income > 0 else 0.0

    reasons = []
    if remaining_budget <= 0:
        decision = "SKIP"
        reasons.append("No remaining investment budget.")
        suggested = 0.0
    else:
        suggested = min(remaining_budget, remaining_loan, max_inv)
        if suggested < min_inv:
            decision = "SKIP"
            reasons.append(f"Amount available ({suggested}) is below your minimum investment ({min_inv}).")
        elif prob is not None and prob >= 0.60:
            decision = "CAUTIOUS"
            reasons.append(f"High predicted default probability ({round(prob*100,1)}%).")
        elif dti > 50 or income <= 0:
            decision = "CAUTIOUS"
            reasons.append(f"Borrower debt-to-income is high ({round(dti,1)}%).")
        else:
            decision = "INVEST"
            reasons.append("Budget available and borrower affordability looks reasonable.")
        if dti <= 35 and (prob is None or prob < 0.30):
            reasons.append("Low debt-to-income and low predicted default risk.")
        suggested = round(suggested, 2)

    return _maybe_llm("lender", {
        "decision": decision,
        "suggested_amount": suggested,
        "reasons": reasons,
        "default_probability": None if prob is None else round(prob, 4),
        "dti_ratio": round(dti, 1),
        "disclaimer": "Advisory only. The lender makes the final decision; this is not a guarantee of returns.",
    })


def admin_verdict(application, fin):
    application = application or {}
    fin = fin or {}
    requested = _num(application.get("requested_amount"))
    rate = _num(application.get("interest_rate"))
    tenure = _num(application.get("tenure_months"), 12)
    existing_loans = _num(fin.get("existing_loans"))

    reasons = []
    risk_factors = []

    if not fin:
        return _maybe_llm("admin", {
            "recommendation": "ADDITIONAL_INFO",
            "reasons": ["No financial profile on file; request additional information."],
            "risk_factors": ["missing_financial_profile"],
            "default_probability": None,
            "disclaimer": "Advisory only. The admin makes the final decision.",
        })

    prob = _default_prob(fin, requested, rate, tenure)
    income = _num(fin.get("monthly_income")) + _num(fin.get("other_income"))
    existing_emi = _num(fin.get("existing_emi"))
    emi, _, _ = calc_emi(requested, rate, tenure)
    dti = ((existing_emi + emi) / income * 100.0) if income > 0 else 0.0
    remaining = income - _num(fin.get("monthly_expenses")) - existing_emi - emi

    if prob is not None and prob >= 0.60:
        risk_factors.append("high_default_probability")
    if dti > 50:
        risk_factors.append("high_dti")
    if remaining < 0:
        risk_factors.append("negative_remaining_money")
    if existing_loans >= 3:
        risk_factors.append("many_existing_loans")

    if remaining < 0 or dti > 50:
        recommendation = "REJECT"
        reasons.append(f"Debt-to-income {round(dti,1)}% and remaining money {round(remaining,2)} indicate unaffordability.")
    elif prob is not None and prob >= 0.60:
        recommendation = "REJECT"
        reasons.append(f"High predicted default probability ({round(prob*100,1)}%).")
    elif risk_factors:
        recommendation = "ADDITIONAL_INFO"
        reasons.append("Some risk factors present; request additional information before deciding.")
    else:
        recommendation = "APPROVE"
        reasons.append("Affordability and predicted risk look acceptable.")

    return _maybe_llm("admin", {
        "recommendation": recommendation,
        "reasons": reasons,
        "risk_factors": risk_factors,
        "default_probability": None if prob is None else round(prob, 4),
        "dti_ratio": round(dti, 1),
        "disclaimer": "Advisory only. The admin makes the final decision; the chatbot/admin tool cannot approve or reject.",
    })


def lender_overview(preferences, recommendations):
    """Gemini/LLM narrative over the ranked recommendations (models stay source of truth)."""
    recs = recommendations or []
    top = recs[:3]
    if top:
        deterministic = (
            f"{len(recs)} applications match your preferences. Top: "
            + ", ".join(f"{r['application_id'][-6:]} ({r['match_score']}%)" for r in top) + "."
        )
    else:
        deterministic = "No matching applications right now."
    result = {
        "overview": deterministic,
        "top_count": len(top),
        "llm_generated": False,
        "disclaimer": "Preference match, not a guarantee of returns or safety.",
    }
    if _llm_answer is None or not _llm_configured():
        return result
    try:
        result["overview"] = _llm_answer(
            "lender",
            "Summarize these loan recommendations for the lender in 2-3 sentences. Do not guarantee returns.",
            {"preferences": preferences, "recommendations": top},
            [],
        )
        result["llm_generated"] = True
    except Exception:
        result["llm_generated"] = False
    return result


def advise(kind, data):
    data = data or {}
    if kind == "borrower":
        return borrower_advice(
            data.get("financial"),
            data.get("requested_amount"),
            data.get("interest_rate"),
            data.get("tenure_months"),
        )
    if kind == "lender":
        return lender_verdict(data.get("portfolio"), data.get("loan"), data.get("financial"))
    if kind == "admin":
        return admin_verdict(data.get("application"), data.get("financial"))
    if kind == "lender_overview":
        return lender_overview(data.get("preferences"), data.get("recommendations"))
    raise ValueError("Unknown advisory kind: " + str(kind))


if __name__ == "__main__":
    import json
    fin = {"monthly_income": 50000, "other_income": 10000, "monthly_expenses": 20000,
           "existing_emi": 0, "existing_loans": 0, "work_experience": 2, "employment_type": "salaried"}
    print(json.dumps(borrower_advice(fin, 200000, 10, 15), indent=2))