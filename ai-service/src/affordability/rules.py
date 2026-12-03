"""Transparent affordability rules and EMI math (synthetic, rule-based)."""

import numpy as np

MAX_DTI = 0.35  # configurable maximum debt-to-income threshold


def emi(principal, annual_rate, months):
    P = float(principal)
    N = float(months)
    R = float(annual_rate) / 12.0 / 100.0
    if P <= 0 or N <= 0:
        return 0.0
    if R == 0:
        return P / N
    factor = (1 + R) ** N
    return (P * R * factor) / (factor - 1)


def affordable_principal(available_emi, annual_rate, months):
    """Inverse of EMI: max principal for a given EMI capacity."""
    E = float(available_emi)
    N = float(months)
    R = float(annual_rate) / 12.0 / 100.0
    if E <= 0 or N <= 0:
        return 0.0
    if R == 0:
        return E * N
    factor = (1 + R) ** N
    return E * (factor - 1) / (R * factor)


def rule_target(total_income, existing_emi, annual_rate, months, max_dti=MAX_DTI):
    """Rule-based maximum affordable principal (the training target)."""
    max_debt = max(total_income, 0) * max_dti
    available_emi = max(max_debt - max(existing_emi, 0), 0.0)
    return affordable_principal(available_emi, annual_rate, months)


def recommend(financials, requested_amount, annual_rate, months, max_dti=MAX_DTI):
    """
    financials: dict with monthly_income, other_income, monthly_expenses,
                existing_emi, work_experience, employment_type
    Returns a documented advisory recommendation. Never exceeds the rule limit.
    """
    total_income = float(financials.get("monthly_income", 0) or 0) + float(
        financials.get("other_income", 0) or 0
    )
    existing_emi = float(financials.get("existing_emi", 0) or 0)
    expenses = float(financials.get("monthly_expenses", 0) or 0)

    max_debt = total_income * max_dti
    available_emi = max(max_debt - existing_emi, 0.0)
    rule_limit = rule_target(total_income, existing_emi, annual_rate, months, max_dti)

    requested = max(float(requested_amount or 0), 0.0)
    recommended = max(min(requested, rule_limit), 0.0)

    if recommended <= 0:
        est_emi = 0.0
        total_repayment = 0.0
        total_interest = 0.0
    else:
        est_emi = emi(recommended, annual_rate, months)
        total_repayment = est_emi * float(months)
        total_interest = total_repayment - recommended

    remaining = total_income - expenses - existing_emi - est_emi
    dti = (existing_emi + est_emi) / total_income * 100 if total_income > 0 else 0.0

    if available_emi <= 0:
        explanation = (
            "No available EMI capacity: existing obligations already meet or exceed "
            f"the configured {int(max_dti * 100)}% debt-to-income limit. The requested "
            "loan is currently outside the affordability limit."
        )
    elif requested > rule_limit:
        explanation = (
            f"Requested ₹{requested:,.0f} exceeds the rule-based limit of "
            f"₹{rule_limit:,.0f}. A lower amount of ₹{recommended:,.0f} is suggested."
        )
    else:
        explanation = (
            f"Requested ₹{requested:,.0f} is within the rule-based limit of "
            f"₹{rule_limit:,.0f}."
        )

    return {
        "predicted_max_affordable": None,  # filled by caller if model available
        "rule_max_affordable": round(rule_limit, 2),
        "recommended_amount": round(recommended, 2),
        "estimated_emi": round(est_emi, 2),
        "total_repayment": round(total_repayment, 2),
        "total_interest": round(total_interest, 2),
        "available_emi_capacity": round(available_emi, 2),
        "remaining_monthly_money": round(remaining, 2),
        "dti_ratio": round(dti, 2),
        "total_monthly_income": round(total_income, 2),
        "explanation": explanation,
    }