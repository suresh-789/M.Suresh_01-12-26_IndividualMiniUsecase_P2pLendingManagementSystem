import LoanApplication from "../models/LoanApplication.js";
import Financial from "../models/Financial.js";
import policy from "../config/loan.js";
import * as lenderService from "./lender.service.js";
import { requestAdvisory } from "./aiClient.js";

function fail(message, status) {
  throw Object.assign(new Error(message), { status });
}

function finFields(fin) {
  if (!fin) return null;
  return {
    monthly_income: fin.monthlyIncome ?? null,
    other_income: fin.otherIncome ?? null,
    monthly_expenses: fin.monthlyExpenses ?? null,
    existing_emi: fin.existingEmi ?? null,
    existing_loans: fin.existingLoans ?? null,
    work_experience: fin.workExperience ?? null,
    employment_type: fin.employmentType ?? null,
    loan_to_income_ratio: fin.loanToIncomeRatio ?? null,
    debt_to_income_ratio: fin.debtToIncomeRatio ?? null,
  };
}

// Borrower: acceptance % for the chosen option + an AI-recommended better option.
export async function borrowerAdvice(user, { requestedAmount, tenureMonths, interestRate }) {
  const fin = await Financial.findOne({ user: user.id }).lean();
  // Use the borrower's chosen rate when it is within the allowed range.
  let rate = policy.annualInterestRate;
  if (interestRate != null && interestRate !== "") {
    const r = Number(interestRate);
    if (r >= policy.minInterestRate && r <= policy.maxInterestRate) rate = r;
  }
  const data = {
    financial: finFields(fin),
    requested_amount: Number(requestedAmount),
    interest_rate: rate,
    tenure_months: Number(tenureMonths),
  };
  let ai;
  try {
    ai = await requestAdvisory({ kind: "borrower", data });
  } catch (err) {
    fail(`AI advisory service unavailable: ${err.message}`, 503);
  }
  return ai.advisory;
}

// Lender: invest / cautious / skip verdict for an approved application.
export async function lenderVerdict(user, applicationId) {
  const app = await LoanApplication.findOne({ _id: applicationId, status: "APPROVED" }).lean();
  if (!app) fail("Approved application not found.", 404);
  const [portfolio, fin] = await Promise.all([
    lenderService.portfolio(user),
    Financial.findOne({ user: app.borrowerId }).lean(),
  ]);
  const requested = Number(app.requestedAmount) || 0;
  const funded = Number(app.fundedAmount) || 0;
  const data = {
    portfolio: {
      remaining_budget: portfolio.remainingBudget,
      max_investment: policy.maxAmount,
      min_investment: policy.minAmount,
    },
    loan: {
      requested_amount: requested,
      remaining_amount: Math.max(requested - funded, 0),
      interest_rate: app.interestRate,
      tenure_months: app.tenureMonths,
    },
    financial: finFields(fin),
  };
  let ai;
  try {
    ai = await requestAdvisory({ kind: "lender", data });
  } catch (err) {
    fail(`AI advisory service unavailable: ${err.message}`, 503);
  }
  return ai.advisory;
}

// Admin: approve / reject / additional-info recommendation (advisory only).
export async function adminVerdict(user, applicationId) {
  const app = await LoanApplication.findOne({ _id: applicationId }).lean();
  if (!app) fail("Application not found.", 404);
  const fin = await Financial.findOne({ user: app.borrowerId }).lean();
  const data = {
    application: {
      requested_amount: app.requestedAmount,
      interest_rate: app.interestRate,
      tenure_months: app.tenureMonths,
      status: app.status,
    },
    financial: finFields(fin),
  };
  let ai;
  try {
    ai = await requestAdvisory({ kind: "admin", data });
  } catch (err) {
    fail(`AI advisory service unavailable: ${err.message}`, 503);
  }
  return ai.advisory;
}