import LoanApplication from "../models/LoanApplication.js";
import Financial from "../models/Financial.js";
import policy from "../config/loan.js";

function fail(message, status) {
  throw Object.assign(new Error(message), { status });
}

export function calcEmi(principal, annualRate, months) {
  const P = Number(principal);
  const N = Number(months);
  const R = Number(annualRate) / 12 / 100;
  if (!(P > 0) || !(N > 0) || R < 0) return null;
  if (R === 0) {
    const emi = P / N;
    return { emi, totalInterest: 0, totalRepayment: P };
  }
  const factor = Math.pow(1 + R, N);
  const emi = (P * R * factor) / (factor - 1);
  const totalRepayment = emi * N;
  return { emi, totalInterest: totalRepayment - P, totalRepayment };
}

function fundingStatusOf(doc) {
  const requested = Number(doc.requestedAmount) || 0;
  const funded = Number(doc.fundedAmount) || 0;
  if (requested > 0 && funded >= requested) return "FULLY_FUNDED";
  if (funded > 0) return "PARTIALLY_FUNDED";
  return "NOT_FUNDED";
}

function toPublic(doc) {
  const last = (doc.decisionHistory || []).slice(-1)[0] || null;
  const requested = Number(doc.requestedAmount) || 0;
  const funded = Number(doc.fundedAmount) || 0;
  return {
    id: doc._id.toString(),
    requestedAmount: doc.requestedAmount,
    loanPurpose: doc.loanPurpose,
    interestRate: doc.interestRate,
    tenureMonths: doc.tenureMonths,
    monthlyEMI: doc.monthlyEMI,
    totalInterest: doc.totalInterest,
    totalRepayment: doc.totalRepayment,
    status: doc.status,
    explanation: last ? last.reason : null,
    fundedAmount: funded,
    fundingPercent: requested > 0 ? Math.round((funded / requested) * 100) : 0,
    fundingStatus: fundingStatusOf(doc),
    repaymentStatus: doc.repaymentStatus,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function validateParams({ requestedAmount, tenureMonths }) {
  const P = Number(requestedAmount);
  const N = Number(tenureMonths);
  if (!P || P <= 0) fail("Requested amount must be positive.", 400);
  if (P < policy.minAmount || P > policy.maxAmount) {
    fail(`Requested amount must be between ${policy.minAmount} and ${policy.maxAmount}.`, 400);
  }
  if (!N || N <= 0) fail("Tenure must be positive.", 400);
  if (N < policy.minTenureMonths || N > policy.maxTenureMonths) {
    fail(`Tenure must be between ${policy.minTenureMonths} and ${policy.maxTenureMonths} months.`, 400);
  }
}

// Resolve the borrower-chosen interest rate, clamped to the allowed range.
// A missing rate falls back to the default policy rate.
function resolveRate(interestRate) {
  if (interestRate == null || interestRate === "") return policy.annualInterestRate;
  const r = Number(interestRate);
  if (!r || r <= 0) fail("Interest rate must be positive.", 400);
  if (r < policy.minInterestRate || r > policy.maxInterestRate) {
    fail(`Interest rate must be between ${policy.minInterestRate}% and ${policy.maxInterestRate}%.`, 400);
  }
  return r;
}

async function requireProfile(userId) {
  const fin = await Financial.findOne({ user: userId });
  if (!fin) {
    fail("Please complete your financial profile before applying for a loan.", 400);
  }
  return fin;
}

export function getPolicy() {
  return policy;
}

export function preview({ requestedAmount, tenureMonths, interestRate }) {
  validateParams({ requestedAmount, tenureMonths });
  const rate = resolveRate(interestRate);
  const calc = calcEmi(requestedAmount, rate, tenureMonths);
  if (!calc) fail("Unable to calculate EMI.", 400);
  return {
    requestedAmount: Number(requestedAmount),
    interestRate: rate,
    tenureMonths: Number(tenureMonths),
    monthlyEMI: calc.emi,
    totalInterest: calc.totalInterest,
    totalRepayment: calc.totalRepayment,
  };
}

export function affordability(fin, proposedEmi) {
  const monthlyIncome = fin?.monthlyIncome || 0;
  const otherIncome = fin?.otherIncome || 0;
  const totalMonthlyIncome = monthlyIncome + otherIncome;
  const existingEmi = fin?.existingEmi || 0;
  const monthlyExpenses = fin?.monthlyExpenses || 0;
  const totalDebt = existingEmi + proposedEmi;
  const remaining = totalMonthlyIncome - monthlyExpenses - existingEmi - proposedEmi;
  const dti = totalMonthlyIncome > 0 ? (totalDebt / totalMonthlyIncome) * 100 : 0;
  return {
    totalMonthlyIncome,
    otherIncome,
    existingEmi,
    proposedEmi,
    totalDebt,
    monthlyExpenses,
    remaining,
    dti,
  };
}

export async function apply({ user, requestedAmount, loanPurpose, tenureMonths, interestRate }) {
  if (!loanPurpose) fail("Loan purpose is required.", 400);
  validateParams({ requestedAmount, tenureMonths });
  const rate = resolveRate(interestRate);

  const fin = await requireProfile(user.id);

  // Financial values are computed on the backend using the chosen (validated) rate.
  const calc = calcEmi(requestedAmount, rate, tenureMonths);
  if (!calc) fail("Unable to calculate EMI.", 400);

  const doc = await LoanApplication.create({
    borrowerId: user.id,
    requestedAmount: Number(requestedAmount),
    loanPurpose: String(loanPurpose).trim(),
    interestRate: rate,
    tenureMonths: Number(tenureMonths),
    monthlyEMI: calc.emi,
    totalInterest: calc.totalInterest,
    totalRepayment: calc.totalRepayment,
    status: "PENDING",
  });

  return toPublic(doc);
}

export async function listByUser(user) {
  const docs = await LoanApplication.find({ borrowerId: user.id }).sort({ createdAt: -1 });
  return docs.map(toPublic);
}

export async function getOne(user, id) {
  const doc = await LoanApplication.findOne({ _id: id, borrowerId: user.id });
  if (!doc) fail("Application not found.", 404);
  return toPublic(doc);
}

export async function summaryForUser(user) {
  const fin = await requireProfile(user.id);
  const calc = calcEmi(policy.minAmount, policy.annualInterestRate, policy.minTenureMonths);
  return { financial: fin, policy, sampleEmi: calc };
}