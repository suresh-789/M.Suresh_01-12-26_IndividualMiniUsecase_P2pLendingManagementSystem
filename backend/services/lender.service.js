import LoanApplication from "../models/LoanApplication.js";
import Financial from "../models/Financial.js";
import Investment from "../models/Investment.js";
import Repayment from "../models/Repayment.js";
import policy from "../config/loan.js";
import { requestRecommendations, requestAdvisory } from "./aiClient.js";
import { ensureSchedule } from "./repayment.service.js";
import mongoose from "mongoose";

function fail(message, status) {
  throw Object.assign(new Error(message), { status });
}

function round(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

function loanPublic(doc) {
  return {
    id: doc._id.toString(),
    requestedAmount: doc.requestedAmount,
    loanPurpose: doc.loanPurpose,
    interestRate: doc.interestRate,
    tenureMonths: doc.tenureMonths,
    monthlyEMI: round(doc.monthlyEMI),
    totalInterest: round(doc.totalInterest),
    totalRepayment: round(doc.totalRepayment),
    status: doc.status,
    createdAt: doc.createdAt,
  };
}

// Rule-based, transparent comparison. No ML, no borrower risk classification.
function comparePreferences(app, pref) {
  const out = [];

  // 1. Fits within available budget?
  if (pref.availableBudget == null) {
    out.push({ key: "budget", label: "Fits available budget", result: "unavailable", explanation: "Lender budget not available." });
  } else {
    const fits = app.requestedAmount <= pref.availableBudget;
    out.push({
      key: "budget",
      label: "Fits available budget",
      result: fits ? "match" : "no-match",
      explanation: fits
        ? `Requested ${inr(app.requestedAmount)} is within budget ${inr(pref.availableBudget)}.`
        : `Requested ${inr(app.requestedAmount)} exceeds budget ${inr(pref.availableBudget)}.`,
    });
  }

  // 2. Preferred amount range?
  if (pref.minInvestment == null || pref.maxInvestment == null) {
    out.push({ key: "range", label: "Within preferred amount range", result: "unavailable", explanation: "Lender amount range not available." });
  } else {
    const inRange = app.requestedAmount >= pref.minInvestment && app.requestedAmount <= pref.maxInvestment;
    out.push({
      key: "range",
      label: "Within preferred amount range",
      result: inRange ? "match" : "no-match",
      explanation: inRange
        ? `Requested ${inr(app.requestedAmount)} is within ${inr(pref.minInvestment)}–${inr(pref.maxInvestment)}.`
        : `Requested ${inr(app.requestedAmount)} is outside ${inr(pref.minInvestment)}–${inr(pref.maxInvestment)}.`,
    });
  }

  // 3. Duration match?
  if (pref.preferredDuration == null) {
    out.push({ key: "duration", label: "Matches preferred duration", result: "unavailable", explanation: "Lender preferred duration not available." });
  } else {
    const match = Number(app.tenureMonths) === Number(pref.preferredDuration);
    out.push({
      key: "duration",
      label: "Matches preferred duration",
      result: match ? "match" : "no-match",
      explanation: match
        ? `Loan tenure ${app.tenureMonths} months matches preference.`
        : `Loan tenure ${app.tenureMonths} months differs from preferred ${pref.preferredDuration} months.`,
    });
  }

  // 4. Interest rate vs expected return (only meaningful if expected return is numeric).
  const expected = parseFloat(pref.expectedReturn);
  if (Number.isNaN(expected)) {
    out.push({ key: "return", label: "Interest rate vs expected return", result: "unavailable", explanation: "Expected return preference is not numeric; comparison unavailable." });
  } else {
    const rate = Number(app.interestRate);
    const meets = rate >= expected;
    out.push({
      key: "return",
      label: "Interest rate vs expected return",
      result: meets ? "match" : "no-match",
      explanation: meets
        ? `Loan rate ${rate}% meets expected return ${expected}%.`
        : `Loan rate ${rate}% is below expected return ${expected}%.`,
    });
  }

  // 5. Lender risk preference availability (lender's own preference, not borrower risk).
  if (!pref.riskLevel) {
    out.push({ key: "risk", label: "Lender risk preference", result: "unavailable", explanation: "Lender risk preference not available." });
  } else {
    out.push({
      key: "risk",
      label: "Lender risk preference",
      result: "info",
      explanation: `Lender prefers ${pref.riskLevel} risk. Borrower risk is not classified in this step.`,
    });
  }

  return out;
}

function summarize(comparisons) {
  const matches = comparisons.filter((c) => c.result === "match").length;
  const noMatch = comparisons.filter((c) => c.result === "no-match").length;
  if (noMatch === 0 && matches > 0) return "match";
  if (matches === 0 && noMatch > 0) return "no-match";
  if (matches > 0 && noMatch > 0) return "partial";
  return "unavailable";
}

async function getLenderProfile(lender) {
  return Financial.findOne({ user: lender.id });
}

async function approvedApplications() {
  return LoanApplication.find({ status: "APPROVED" })
    .populate("borrowerId", "firstName lastName")
    .sort({ createdAt: -1 });
}

export async function dashboard(lender) {
  const pref = await getLenderProfile(lender);
  const apps = await approvedApplications();

  const totalApproved = apps.length;
  const durationMatch = pref?.preferredDuration
    ? apps.filter((a) => Number(a.tenureMonths) === Number(pref.preferredDuration)).length
    : 0;
  const amountMatch =
    pref?.minInvestment != null && pref?.maxInvestment != null
      ? apps.filter((a) => a.requestedAmount >= pref.minInvestment && a.requestedAmount <= pref.maxInvestment).length
      : 0;

  const budget = await lenderBudget(lender);

  return {
    totalApproved,
    durationMatch,
    amountMatch,
    availableBudget: pref?.availableBudget ?? null,
    remainingBudget: budget.remaining != null ? round(budget.remaining) : null,
    totalInvested: round(budget.invested),
    activeInvestments: await Investment.countDocuments({ lenderId: lender.id, investmentStatus: "ACTIVE" }),
    riskLevel: pref?.riskLevel ?? null,
  };
}

export async function list(lender) {
  const pref = await getLenderProfile(lender);
  const apps = await approvedApplications();
  return apps.map((a) => {
    const comparisons = comparePreferences(a, pref || {});
    return {
      ...loanPublic(a),
      borrowerName: `${a.borrowerId?.firstName || ""} ${a.borrowerId?.lastName || ""}`.trim(),
      comparisonSummary: summarize(comparisons),
    };
  });
}

export async function details(lender, id) {
  const pref = await getLenderProfile(lender);
  const doc = await LoanApplication.findOne({ _id: id, status: "APPROVED" }).populate(
    "borrowerId",
    "firstName lastName email"
  );
  if (!doc) fail("Approved application not found.", 404);

  const fin = await Financial.findOne({ user: doc.borrowerId._id });

const monthlyIncome = fin?.monthlyIncome ?? null;
  const otherIncome = fin?.otherIncome ?? null;
  const totalMonthlyIncome =
    monthlyIncome != null || otherIncome != null ? (monthlyIncome || 0) + (otherIncome || 0) : null;
  const monthlyExpenses = fin?.monthlyExpenses ?? null;
  const proposedEmi = doc.monthlyEMI;

  // Live existing obligations: declared external loans + the borrower's active
  // loans in this system (fully funded and still repaying). This keeps the
  // Existing Loans / Existing EMI figures updated as loans are disbursed/repaid.
  const declaredExistingEmi = Number(fin?.existingEmi) || 0;
  const declaredExistingLoans = Number(fin?.existingLoans) || 0;
  const activeLoanDocs = await LoanApplication.find({
    borrowerId: doc.borrowerId._id,
    status: "APPROVED",
    repaymentStatus: { $in: ["PENDING", "ACTIVE"] },
  });
  const activeLoans = [];
  let systemEmi = 0;
  let systemOutstanding = 0;
  for (const al of activeLoanDocs) {
    if (!(Number(al.fundedAmount) >= Number(al.requestedAmount))) continue;
    await ensureSchedule(al);
    const rows = await Repayment.find({ loanApplicationId: al._id });
    let out = 0;
    for (const r of rows) out += round(r.emiAmount) - round(r.paidAmount);
    systemEmi += Number(al.monthlyEMI) || 0;
    systemOutstanding += out;
    activeLoans.push({
      id: al._id.toString(),
      outstanding: round(out),
      emi: round(al.monthlyEMI),
      status: al.repaymentStatus,
    });
  }
  const viewedActive = activeLoanDocs.some((a) => a._id.toString() === doc._id.toString());
  const existingEmi = round(declaredExistingEmi + systemEmi);
  const existingLoans = round(declaredExistingLoans + systemOutstanding);
  // Existing EMI already counts the viewed loan when it is active; add the
  // proposed EMI only when this loan is not yet an active obligation.
  const totalEmiObligations = round(existingEmi + (viewedActive ? 0 : proposedEmi));
  const remaining =
    totalMonthlyIncome != null && monthlyExpenses != null
      ? totalMonthlyIncome - monthlyExpenses - totalEmiObligations
      : null;
  const dti =
    totalMonthlyIncome && totalMonthlyIncome > 0
      ? (totalEmiObligations / totalMonthlyIncome) * 100
      : null;

const comparisons = comparePreferences(doc, pref || {});

  // Live repayment progress so the lender sees updated EMIs / outstanding amount.
  let repayment = null;
  const fullyFunded =
    Number(doc.fundedAmount) >= Number(doc.requestedAmount) && Number(doc.requestedAmount) > 0;
  if (fullyFunded) {
    await ensureSchedule(doc);
    const rows = await Repayment.find({ loanApplicationId: doc._id }).sort({ installmentNumber: 1 });
    const now = new Date();
    let paidCount = 0;
    let totalPaid = 0;
    let remainingAmount = 0;
    for (const r of rows) {
      const paid = round(r.paidAmount);
      const emi = round(r.emiAmount);
      if (paid >= emi && emi > 0) paidCount++;
      else if (new Date(r.dueDate) < now && paid < emi) {
        // overdue but still counted as not paid
      }
      totalPaid += paid;
      remainingAmount += emi - paid;
    }
    const next = rows
      .filter((r) => round(r.paidAmount) < round(r.emiAmount))
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))[0];
    repayment = {
      totalInstallments: rows.length,
      paidInstallments: paidCount,
      paymentsLeft: rows.length - paidCount,
      totalAmountPaid: round(totalPaid),
      remainingAmount: round(remainingAmount),
      nextEmiAmount: next ? round(next.emiAmount - next.paidAmount) : 0,
      nextDueDate: next ? next.dueDate : null,
      repaymentStatus: doc.repaymentStatus,
    };
  }

  return {
    loan: loanPublic(doc),
    adminStatus: doc.status,
    borrower: {
      name: `${doc.borrowerId?.firstName || ""} ${doc.borrowerId?.lastName || ""}`.trim(),
      employmentType: fin?.employmentType ?? "Not available",
      companyName: fin?.companyName ?? "Not available",
      workExperience: fin?.workExperience ?? "Not available",
      monthlyIncome: monthlyIncome ?? "Not available",
      otherIncome: otherIncome ?? "Not available",
      totalMonthlyIncome: totalMonthlyIncome ?? "Not available",
monthlyExpenses: monthlyExpenses ?? "Not available",
      existingLoans,
      existingEmi,
      declaredExistingLoans: fin?.existingLoans ?? "Not available",
      declaredExistingEmi: fin?.existingEmi ?? "Not available",
      activeLoans,
      proposedEmi: round(proposedEmi),
      totalEmiObligations: totalEmiObligations ?? "Not available",
      dti: dti != null ? round(dti) : "Not available",
      remainingMonthlyMoney: remaining != null ? round(remaining) : "Not available",
      hasFinancialProfile: Boolean(fin),
    },
    comparison: comparisons,
    comparisonSummary: summarize(comparisons),
    repayment,
    repaymentHistoryAvailable: Boolean(repayment),
    repaymentHistoryNote: repayment
      ? "Live repayment progress. Values update as the borrower pays."
      : "Repayment history is not yet available (loan not fully funded).",
  };
}
function fundingOf(app) {
  const requested = Number(app.requestedAmount) || 0;
  const funded = Number(app.fundedAmount) || 0;
  const remaining = Math.max(requested - funded, 0);
  const percent = requested > 0 ? round((funded / requested) * 100) : 0;
  let status = "NOT_FUNDED";
  if (funded >= requested && requested > 0) status = "FULLY_FUNDED";
  else if (funded > 0) status = "PARTIALLY_FUNDED";
  return { requestedAmount: requested, fundedAmount: round(funded), remainingAmount: round(remaining), fundingPercent: percent, fundingStatus: status };
}

export async function funding(lender, id) {
  const app = await LoanApplication.findOne({ _id: id, status: "APPROVED" });
  if (!app) fail("Approved application not found.", 404);
  return fundingOf(app);
}

async function lenderBudget(lender) {
  const pref = await Financial.findOne({ user: lender.id });
  const available = pref?.availableBudget ?? null;
  const agg = await Investment.aggregate([
    { $match: { lenderId: new mongoose.Types.ObjectId(lender.id), investmentStatus: "ACTIVE" } },
    { $group: { _id: null, total: { $sum: "$investedAmount" } } },
  ]);
  const invested = agg[0]?.total || 0;
  const remaining = available != null ? available - invested : null;
  return { available, invested, remaining, min: policy.minAmount, max: policy.maxAmount };
}

export async function invest(lender, { loanApplicationId, amount }) {
  const amt = Number(amount);
  if (!amt || amt <= 0) fail("Investment amount must be positive.", 400);
  if (amt < policy.minAmount || amt > policy.maxAmount) {
    fail(`Investment must be between ${policy.minAmount} and ${policy.maxAmount}.`, 400);
  }

  const budget = await lenderBudget(lender);
  if (budget.available == null) fail("Lender investment budget is not set.", 400);
  if (amt > budget.remaining) fail("Investment exceeds available budget.", 400);

  const app = await LoanApplication.findOne({ _id: loanApplicationId, status: "APPROVED" });
  if (!app) fail("Approved application not found.", 404);
  const remainingNeeded = Number(app.requestedAmount) - Number(app.fundedAmount || 0);
  if (remainingNeeded <= 0) fail("Application is already fully funded.", 409);
  if (amt > remainingNeeded) fail("Investment exceeds remaining unfunded amount.", 400);

  // Atomic, concurrency-safe funding increment. The $expr guard guarantees
  // fundedAmount + amount never exceeds requestedAmount, even across lenders.
  const updated = await LoanApplication.findOneAndUpdate(
    {
      _id: loanApplicationId,
      status: "APPROVED",
      $expr: { $lte: [{ $add: [{ $ifNull: ["$fundedAmount", 0] }, amt] }, "$requestedAmount"] },
    },
    { $inc: { fundedAmount: amt } },
    { new: true }
  );
  if (!updated) fail("Application is already fully funded or unavailable.", 409);

  let investment;
  try {
    investment = await Investment.create({
      lenderId: lender.id,
      loanApplicationId,
      borrowerId: app.borrowerId,
      investedAmount: amt,
      interestRate: app.interestRate,
      tenureMonths: app.tenureMonths,
      investmentStatus: "ACTIVE",
    });
  } catch (err) {
    // Compensate: roll back the funding increment if the investment write fails.
    await LoanApplication.updateOne({ _id: loanApplicationId }, { $inc: { fundedAmount: -amt } });
    throw err;
  }

  return {
    investment: {
      id: investment._id.toString(),
      loanApplicationId,
      investedAmount: investment.investedAmount,
      interestRate: investment.interestRate,
      tenureMonths: investment.tenureMonths,
      investmentStatus: investment.investmentStatus,
      createdAt: investment.createdAt,
    },
    funding: fundingOf(updated),
    budget: { available: budget.available, invested: budget.invested + amt, remaining: budget.remaining - amt },
  };
}

export async function listInvestments(lender) {
  const docs = await Investment.find({ lenderId: lender.id })
    .populate("loanApplicationId", "requestedAmount fundedAmount status")
    .sort({ createdAt: -1 });
  return docs.map((d) => {
    const app = d.loanApplicationId;
    return {
      id: d._id.toString(),
      loanApplicationId: d.loanApplicationId._id.toString(),
      investedAmount: d.investedAmount,
      interestRate: d.interestRate,
      tenureMonths: d.tenureMonths,
      investmentStatus: d.investmentStatus,
      createdAt: d.createdAt,
      funding: fundingOf(app),
    };
  });
}

export async function investmentDetails(lender, id) {
  const inv = await Investment.findOne({ _id: id, lenderId: lender.id }).populate(
    "loanApplicationId",
    "requestedAmount fundedAmount loanPurpose interestRate tenureMonths status"
  );
  if (!inv) fail("Investment not found.", 404);
  const app = inv.loanApplicationId;
  const fin = await Financial.findOne({ user: inv.borrowerId });

  const monthlyIncome = fin?.monthlyIncome ?? null;
  const otherIncome = fin?.otherIncome ?? null;
  const totalMonthlyIncome =
    monthlyIncome != null || otherIncome != null ? (monthlyIncome || 0) + (otherIncome || 0) : null;
  const existingEmi = fin?.existingEmi ?? null;
  const monthlyExpenses = fin?.monthlyExpenses ?? null;

  return {
    investment: {
      id: inv._id.toString(),
      investedAmount: inv.investedAmount,
      interestRate: inv.interestRate,
      tenureMonths: inv.tenureMonths,
      investmentStatus: inv.investmentStatus,
      createdAt: inv.createdAt,
    },
    loan: {
      id: app._id.toString(),
      loanPurpose: app.loanPurpose,
      requestedAmount: app.requestedAmount,
      interestRate: app.interestRate,
      tenureMonths: app.tenureMonths,
      status: app.status,
      funding: fundingOf(app),
    },
    borrowerSummary: {
      employmentType: fin?.employmentType ?? "Not available",
      companyName: fin?.companyName ?? "Not available",
      monthlyIncome: monthlyIncome ?? "Not available",
      otherIncome: otherIncome ?? "Not available",
      totalMonthlyIncome: totalMonthlyIncome ?? "Not available",
      monthlyExpenses: monthlyExpenses ?? "Not available",
      existingEmi: existingEmi ?? "Not available",
      hasFinancialProfile: Boolean(fin),
    },
    note: "This is a simulated investment commitment only. No real funds were transferred.",
  };
}

export async function portfolio(lender) {
  const budget = await lenderBudget(lender);
  const docs = await Investment.find({ lenderId: lender.id }).populate(
    "loanApplicationId",
    "requestedAmount fundedAmount status"
  );

  const totalInvested = docs.filter((d) => d.investmentStatus === "ACTIVE").reduce((s, d) => s + d.investedAmount, 0);
  const active = docs.filter((d) => d.investmentStatus === "ACTIVE").length;
  const completed = docs.filter((d) => d.investmentStatus === "COMPLETED").length;

  const byApp = {};
  for (const d of docs) {
    const key = d.loanApplicationId._id.toString();
    byApp[key] = (byApp[key] || 0) + d.investedAmount;
  }
  const distribution = Object.entries(byApp).map(([loanApplicationId, amount]) => ({
    loanApplicationId,
    amount: round(amount),
    percentOfInvested: totalInvested > 0 ? round((amount / totalInvested) * 100) : 0,
  }));

  const percentBudgetAllocated = budget.available && budget.available > 0 ? round((totalInvested / budget.available) * 100) : 0;
  const distinctApps = Object.keys(byApp).length;
  const maxConc = distribution.reduce((m, d) => Math.max(m, d.percentOfInvested), 0);

  return {
    totalInvested: round(totalInvested),
    remainingBudget: budget.remaining != null ? round(budget.remaining) : null,
    availableBudget: budget.available,
    numberOfInvestments: docs.length,
    activeInvestments: active,
    completedInvestments: completed,
    percentBudgetAllocated,
    distinctLoanApplications: distinctApps,
    investmentConcentration: maxConc,
    distribution,
    projectedReturnsNote: "Projected returns are not shown. Actual returns require repayment records, which do not exist yet.",
  };
}

// Step 8.6: AI lender recommendations (content-based, weighted similarity).
// Node authenticates the lender, fetches eligible applications + borrower financials,
// and delegates scoring to the Python AI service. The client never supplies a lender id.
export async function recommendations(lender) {
  const pref = await getLenderProfile(lender);
  const budget = await lenderBudget(lender);

  // Eligible: APPROVED and not completed, with remaining unfunded amount.
  const apps = await LoanApplication.find({
    status: "APPROVED",
    repaymentStatus: { $ne: "COMPLETED" },
  })
    .populate("borrowerId", "firstName lastName")
    .sort({ createdAt: -1 });

  const borrowerIds = apps.map((a) => a.borrowerId?._id).filter(Boolean);
  const fins = borrowerIds.length
    ? await Financial.find({ user: { $in: borrowerIds } })
    : [];
  const finByUser = new Map(fins.map((f) => [f.user.toString(), f]));

  const availableLoans = apps.map((a) => {
    const f = fundingOf(a);
    const fin = finByUser.get(a.borrowerId?._id?.toString());
    const monthlyIncome = fin?.monthlyIncome ?? null;
    const otherIncome = fin?.otherIncome ?? null;
    const totalIncome =
      monthlyIncome != null || otherIncome != null ? (monthlyIncome || 0) + (otherIncome || 0) : null;
    const existingEmi = fin?.existingEmi ?? null;
    const lti =
      totalIncome && totalIncome > 0 ? round(a.requestedAmount / totalIncome) : null;
    const dti =
      totalIncome && totalIncome > 0 && existingEmi != null
        ? round((existingEmi + (a.monthlyEMI || 0)) / totalIncome)
        : null;
    return {
      application_id: a._id.toString(),
      requested_amount: a.requestedAmount,
      interest_rate: a.interestRate,
      tenure_months: a.tenureMonths,
      funded_amount: f.fundedAmount,
      remaining_amount: f.remainingAmount,
      funding_status: f.fundingStatus,
      status: a.status,
      repayment_status: a.repaymentStatus,
      monthly_income: monthlyIncome,
      other_income: otherIncome,
      monthly_expenses: fin?.monthlyExpenses ?? null,
      existing_emi: existingEmi,
      existing_loans: fin?.existingLoans ?? null,
      work_experience: fin?.workExperience ?? null,
      employment_type: fin?.employmentType ?? null,
      loan_to_income_ratio: lti,
      debt_to_income_ratio: dti,
    };
  });

  const lenderProfile = {
    available_budget: budget.remaining != null ? round(budget.remaining) : null,
    min_investment: pref?.minInvestment ?? null,
    max_investment: pref?.maxInvestment ?? null,
    preferred_duration: pref?.preferredDuration ?? null,
    risk_level: pref?.riskLevel ?? null,
    expected_return: pref?.expectedReturn ?? null,
    investment_experience: pref?.investmentExperience ?? null,
  };

  let ai;
  try {
    ai = await requestRecommendations({
      lender_profile: lenderProfile,
      available_loans: availableLoans,
    });
  } catch (err) {
    fail(`AI recommendation service unavailable: ${err.message}`, 503);
  }

  const recommendations = (ai.recommendations || []).map((r) => {
    const app = apps.find((a) => a._id.toString() === r.application_id);
    const f = app ? fundingOf(app) : null;
    return {
      ...r,
      loan: app
        ? {
            id: app._id.toString(),
            loanPurpose: app.loanPurpose,
            requestedAmount: app.requestedAmount,
            interestRate: app.interestRate,
            tenureMonths: app.tenureMonths,
            borrowerName: `${app.borrowerId?.firstName || ""} ${app.borrowerId?.lastName || ""}`.trim(),
          }
        : null,
      funding: f,
    };
  });

  // Hybrid: Gemini narrative over the ranked recommendations (models stay source of truth).
  let overview = null;
  try {
    const ov = await requestAdvisory({
      kind: "lender_overview",
      data: { preferences: lenderProfile, recommendations },
    });
    overview = ov.advisory;
  } catch {
    overview = null;
  }

  return {
    lenderPreferences: lenderProfile,
    availableBudget: budget.available,
    remainingBudget: budget.remaining != null ? round(budget.remaining) : null,
    weights: ai.weights,
    disclaimer: ai.disclaimer,
    count: ai.count,
    overview,
    recommendations,
    note: "AI recommendations are based on preference similarity. The match score is not a default probability and is not a guarantee of returns or safety.",
  };
}
