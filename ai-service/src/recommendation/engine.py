"""Content-based lender recommendation engine with weighted similarity scoring.

Reusable entry point:
    recommend_loans_for_lender(lender_profile, available_loans) -> list[dict]

This module NEVER trains or modifies the default prediction model. It only calls
the existing ``predict_default`` function to obtain a predicted default
probability, and uses that as ONE input to suitability. The match score is a
preference-alignment score, NOT a default probability and NOT a guarantee.
"""

import math
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from src.recommendation.config import (
    WEIGHTS,
    DEFAULT_PROB_BANDS,
    RISK_PREFERENCE_ORDER,
)

try:
    from src.default_prediction.predict import predict_default
except Exception:  # pragma: no cover - model artifacts may be absent
    predict_default = None


NEUTRAL = 50.0  # neutral component score when a preference is unavailable


def _num(value):
    """Coerce to float or return None (never raise)."""
    if value is None:
        return None
    try:
        f = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(f) or math.isinf(f):
        return None
    return f


def _normalize_weights(weights):
    total = sum(weights.values())
    if total <= 0:
        # Fall back to equal weights that sum to 1.0.
        n = len(weights)
        return {k: 1.0 / n for k in weights}
    return {k: v / total for k, v in weights.items()}


WEIGHTS_N = _normalize_weights(WEIGHTS)


def _clip(v, lo=0.0, hi=100.0):
    return max(lo, min(hi, v))


def _similarity_ratio(a, b):
    """Similarity in [0,100] between two non-negative magnitudes."""
    if a is None or b is None or a <= 0 or b <= 0:
        return NEUTRAL
    return _clip(min(a, b) / max(a, b) * 100.0)


def _band_for_prob(prob):
    if prob is None:
        return None
    for b in DEFAULT_PROB_BANDS:
        if b["min"] <= prob < b["max"]:
            return b["name"]
    return DEFAULT_PROB_BANDS[-1]["name"]


def _risk_match_score(risk_pref, default_prob):
    """Compare lender risk preference with the model's default-prob band.

    This is preference alignment only. It does not classify the borrower and is
    not a safety guarantee.
    """
    if not risk_pref:
        return NEUTRAL, "unavailable"
    band = _band_for_prob(default_prob)
    if band is None:
        return NEUTRAL, "unavailable"
    pref_order = RISK_PREFERENCE_ORDER.get(str(risk_pref).lower())
    band_order = RISK_PREFERENCE_ORDER.get(band)
    if pref_order is None or band_order is None:
        return NEUTRAL, "unavailable"
    dist = abs(pref_order - band_order)
    score = _clip(100.0 - dist * 40.0)
    return score, "available"


def _cosine(vec_a, vec_b):
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    na = math.sqrt(sum(a * a for a in vec_a))
    nb = math.sqrt(sum(b * b for b in vec_b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


def _explanation(budget_s, range_s, tenure_s, risk_s, return_s, risk_note):
    parts = []
    ranked = sorted(
        [
            ("budget", budget_s),
            ("range", range_s),
            ("tenure", tenure_s),
            ("risk", risk_s),
            ("return", return_s),
        ],
        key=lambda x: x[1],
        reverse=True,
    )
    label = {
        "budget": "your available budget",
        "range": "your preferred investment range",
        "tenure": "your preferred loan duration",
        "risk": "your risk preference",
        "return": "your expected return",
    }
    top = [k for k, v in ranked[:2] if v >= 60]
    if top:
        parts.append("This application aligns well with " + " and ".join(label[k] for k in top) + ".")
    else:
        parts.append("This application only partially aligns with your stated preferences.")
    if risk_note == "unavailable":
        parts.append("A predicted default probability was unavailable, so risk preference could not be scored.")
    parts.append("This is an AI recommendation based on preference similarity, not a guarantee of returns or safety.")
    return " ".join(parts)


def _eligible(loan, min_investment):
    status = str(loan.get("status", "")).upper()
    repay = str(loan.get("repayment_status", "")).upper()
    requested = _num(loan.get("requested_amount"))
    funded = _num(loan.get("funded_amount")) or 0.0
    remaining = _num(loan.get("remaining_amount"))
    if remaining is None and requested is not None:
        remaining = max(requested - funded, 0.0)
    if status != "APPROVED":
        return False, None
    if repay == "COMPLETED":
        return False, None
    if requested is None or requested <= 0:
        return False, None
    if remaining is None or remaining <= 0:
        return False, None
    if funded >= requested:
        return False, None
    if min_investment is not None and remaining < min_investment:
        return False, None
    return True, remaining


def recommend_loans_for_lender(lender_profile, available_loans):
    """Return a list of recommendation dicts sorted by match_score (desc).

    lender_profile keys (all optional, snake_case):
        available_budget, min_investment, max_investment, preferred_duration,
        risk_level, expected_return, investment_experience

    available_loans: list of dicts with keys:
        application_id, requested_amount, interest_rate, tenure_months,
        funded_amount, remaining_amount, funding_status, status, repayment_status,
        and borrower financial fields (monthly_income, other_income,
        monthly_expenses, existing_emi, existing_loans, work_experience,
        employment_type, loan_to_income_ratio, debt_to_income_ratio)
    """
    lp = lender_profile or {}
    loans = available_loans or []

    available_budget = _num(lp.get("available_budget"))
    min_investment = _num(lp.get("min_investment"))
    max_investment = _num(lp.get("max_investment"))
    preferred_duration = _num(lp.get("preferred_duration"))
    risk_level = lp.get("risk_level")
    expected_return = _num(lp.get("expected_return"))

    recommendations = []
    seen = set()

    for loan in loans:
        app_id = loan.get("application_id") or loan.get("id")
        if app_id is None or app_id in seen:
            continue

        ok, remaining = _eligible(loan, min_investment)
        if not ok:
            continue

        requested = _num(loan.get("requested_amount"))
        interest_rate = _num(loan.get("interest_rate"))
        tenure = _num(loan.get("tenure_months"))

        # ---- Recommended investment (never exceeds budget / remaining / max) ----
        caps = [remaining]
        if available_budget is not None:
            caps.append(available_budget)
        if max_investment is not None:
            caps.append(max_investment)
        recommended = max(0.0, min(caps))
        if min_investment is not None and recommended < min_investment:
            # Cannot satisfy the lender's minimum -> not recommendable.
            continue
        if recommended <= 0:
            continue

        # ---- Component scores ----
        if available_budget is None:
            budget_s, budget_note = NEUTRAL, "unavailable"
        else:
            budget_s, budget_note = _clip(min(1.0, available_budget / requested) * 100.0), "available"

        if min_investment is None or max_investment is None:
            range_s, range_note = NEUTRAL, "unavailable"
        else:
            if min_investment <= recommended <= max_investment:
                range_s, range_note = 100.0, "available"
            else:
                range_s, range_note = _similarity_ratio(recommended, min_investment if recommended < min_investment else max_investment), "available"

        if preferred_duration is None:
            tenure_s, tenure_note = NEUTRAL, "unavailable"
        else:
            tenure_s, tenure_note = _similarity_ratio(tenure, preferred_duration), "available"

        # ---- Risk: reuse existing default model (no retraining) ----
        default_prob = None
        if predict_default is not None:
            try:
                fin = {
                    "monthly_income": loan.get("monthly_income"),
                    "other_income": loan.get("other_income"),
                    "monthly_expenses": loan.get("monthly_expenses"),
                    "existing_emi": loan.get("existing_emi"),
                    "existing_loans": loan.get("existing_loans"),
                    "work_experience": loan.get("work_experience"),
                    "employment_type": loan.get("employment_type") or "unknown",
                    "requested_amount": requested,
                    "interest_rate": interest_rate,
                    "tenure_months": tenure,
                    "loan_to_income_ratio": loan.get("loan_to_income_ratio"),
                    "debt_to_income_ratio": loan.get("debt_to_income_ratio"),
                }
                default_prob = predict_default(fin).get("default_probability")
            except Exception:
                default_prob = None
        risk_s, risk_note = _risk_match_score(risk_level, default_prob)
        risk_band = _band_for_prob(default_prob)

        if expected_return is None:
            return_s, return_note = NEUTRAL, "unavailable"
        elif interest_rate is None:
            return_s, return_note = NEUTRAL, "unavailable"
        elif interest_rate >= expected_return:
            return_s, return_note = 100.0, "available"
        else:
            return_s, return_note = _clip(interest_rate / expected_return * 100.0), "available"

        # ---- Weighted match score (weights sum to 1.0) ----
        match = (
            budget_s * WEIGHTS_N["budget"]
            + range_s * WEIGHTS_N["range"]
            + tenure_s * WEIGHTS_N["tenure"]
            + risk_s * WEIGHTS_N["risk"]
            + return_s * WEIGHTS_N["return"]
        )
        match = round(_clip(match), 2)

        # ---- Cosine similarity over numeric preference alignment (tie-breaker) ----
        pref_vec = [
            available_budget or 0.0,
            preferred_duration or 0.0,
            expected_return or 0.0,
        ]
        loan_vec = [
            requested or 0.0,
            tenure or 0.0,
            interest_rate or 0.0,
        ]
        cosine = round(_cosine(pref_vec, loan_vec), 4)

        seen.add(app_id)
        recommendations.append(
            {
                "application_id": app_id,
                "recommended_investment": round(recommended, 2),
                "match_score": match,
                "budget_match": round(budget_s, 2),
                "investment_range_match": round(range_s, 2),
                "tenure_match": round(tenure_s, 2),
                "risk_match": round(risk_s, 2),
                "expected_return_match": round(return_s, 2),
                "preference_cosine_similarity": cosine,
                "predicted_default_probability": None if default_prob is None else round(default_prob, 4),
                "predicted_risk_category": None if risk_band is None else risk_band.upper(),
                "funding_status": loan.get("funding_status"),
                "explanation": _explanation(budget_s, range_s, tenure_s, risk_s, return_s, risk_note),
                "_notes": {
                    "budget": budget_note,
                    "range": range_note,
                    "tenure": tenure_note,
                    "risk": risk_note,
                    "return": return_note,
                },
            }
        )

    # Sort by match_score desc, then cosine similarity desc, then app id for stability.
    recommendations.sort(key=lambda r: (-r["match_score"], -r["preference_cosine_similarity"], str(r["application_id"])))
    return recommendations


if __name__ == "__main__":
    import json

    demo_lender = {
        "available_budget": 500000,
        "min_investment": 10000,
        "max_investment": 300000,
        "preferred_duration": 24,
        "risk_level": "low",
        "expected_return": "9",
    }
    demo_loans = [
        {
            "application_id": "APP123",
            "requested_amount": 300000,
            "interest_rate": 10,
            "tenure_months": 24,
            "funded_amount": 0,
            "remaining_amount": 300000,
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
            "loan_to_income_ratio": 4.6,
            "debt_to_income_ratio": 0.18,
        }
    ]
    print(json.dumps(recommend_loans_for_lender(demo_lender, demo_loans), indent=2))