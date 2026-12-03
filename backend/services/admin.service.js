import LoanApplication from "../models/LoanApplication.js";
import Financial from "../models/Financial.js";
import Investment from "../models/Investment.js";
import User from "../models/User.js";
import { requestAdvisory } from "./aiClient.js";

const FINALIZED = ["APPROVED", "REJECTED"];
const VALID_TARGET = ["APPROVED", "REJECTED", "ADDITIONAL_INFO_REQUIRED"];

function fail(message, status) {
  throw Object.assign(new Error(message), { status });
}

function round(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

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
    updatedAt: doc.updatedAt,
  };
}

function historyPublic(doc) {
  return (doc.decisionHistory || []).map((h) => ({
    adminId: h.adminId.toString(),
    previousStatus: h.previousStatus,
    newStatus: h.newStatus,
    reason: h.reason,
    decidedAt: h.decidedAt,
  }));
}

export async function stats() {
  const [total, pending, approved, rejected, additional] = await Promise.all([
    LoanApplication.countDocuments({}),
    LoanApplication.countDocuments({ status: "PENDING" }),
    LoanApplication.countDocuments({ status: "APPROVED" }),
    LoanApplication.countDocuments({ status: "REJECTED" }),
    LoanApplication.countDocuments({ status: "ADDITIONAL_INFO_REQUIRED" }),
  ]);
  return { total, pending, approved, rejected, additional };
}

export async function list({ status, search }) {
  const query = {};
  if (status && status !== "ALL") query.status = status;

  let docs = await LoanApplication.find(query)
    .populate("borrowerId", "firstName lastName email")
    .sort({ createdAt: -1 });

  if (search) {
    const s = String(search).toLowerCase();
    docs = docs.filter((d) => {
      const name = `${d.borrowerId?.firstName || ""} ${d.borrowerId?.lastName || ""}`.toLowerCase();
      return d._id.toString().includes(s) || name.includes(s);
    });
  }

  return docs.map((d) => ({
    ...loanPublic(d),
    borrowerName: `${d.borrowerId?.firstName || ""} ${d.borrowerId?.lastName || ""}`.trim(),
    borrowerEmail: d.borrowerId?.email || "",
  }));
}

export async function details(id) {
  const doc = await LoanApplication.findById(id).populate("borrowerId", "firstName lastName email");
  if (!doc) fail("Application not found.", 404);

  const fin = await Financial.findOne({ user: doc.borrowerId._id });

  const monthlyIncome = fin?.monthlyIncome || 0;
  const otherIncome = fin?.otherIncome || 0;
  const totalMonthlyIncome = monthlyIncome + otherIncome;
  const existingEmi = fin?.existingEmi || 0;
  const monthlyExpenses = fin?.monthlyExpenses || 0;
  const totalDebt = existingEmi + doc.monthlyEMI;
  const remaining = totalMonthlyIncome - monthlyExpenses - existingEmi - doc.monthlyEMI;
  const dti = totalMonthlyIncome > 0 ? (totalDebt / totalMonthlyIncome) * 100 : 0;

  return {
    loan: loanPublic(doc),
    borrower: {
      name: `${doc.borrowerId?.firstName || ""} ${doc.borrowerId?.lastName || ""}`.trim(),
      email: doc.borrowerId?.email || "",
      employmentType: fin?.employmentType || null,
      companyName: fin?.companyName || null,
      monthlyIncome: fin?.monthlyIncome ?? null,
      otherIncome: fin?.otherIncome ?? null,
      monthlyExpenses: fin?.monthlyExpenses ?? null,
      existingLoans: fin?.existingLoans ?? null,
      existingEmi: fin?.existingEmi ?? null,
      workExperience: fin?.workExperience ?? null,
      hasFinancialProfile: Boolean(fin),
    },
    analysis: {
      totalMonthlyIncome: round(totalMonthlyIncome),
      totalMonthlyDebtObligations: round(totalDebt),
      dti: round(dti),
      remainingMonthlyMoney: round(remaining),
    },
    history: historyPublic(doc),
  };
}

export async function decide({ admin, id, newStatus, reason }) {
  if (!VALID_TARGET.includes(newStatus)) fail("Invalid decision status.", 400);
  if (!reason || !String(reason).trim()) fail("A reason is required for any decision.", 400);

  const doc = await LoanApplication.findById(id);
  if (!doc) fail("Application not found.", 404);

  if (FINALIZED.includes(doc.status)) {
    fail("This application is already finalized and cannot be changed.", 409);
  }
  if (doc.status === newStatus) {
    fail(`Application is already ${newStatus}.`, 409);
  }

  const previousStatus = doc.status;
  doc.status = newStatus;
  doc.lastUpdatedBy = admin.id;
  doc.decisionHistory.push({
    adminId: admin.id,
    previousStatus,
    newStatus,
    reason: String(reason).trim(),
    decidedAt: new Date(),
  });
  await doc.save();

  return {
    ...loanPublic(doc),
    previousStatus,
    history: historyPublic(doc),
  };
}

export async function history(id) {
  const doc = await LoanApplication.findById(id);
  if (!doc) fail("Application not found.", 404);
  return historyPublic(doc);
}

// Public borrower-facing view: only status + latest admin explanation.
export async function borrowerStatus(userId, id) {
  const doc = await LoanApplication.findOne({ _id: id, borrowerId: userId });
  if (!doc) fail("Application not found.", 404);
  const last = (doc.decisionHistory || []).slice(-1)[0] || null;
  return {
    id: doc._id.toString(),
    status: doc.status,
    explanation: last ? last.reason : null,
    updatedAt: doc.updatedAt,
  };
}

// ---------------------------------------------------------------------------
// User management (admin)
// ---------------------------------------------------------------------------

const ROLES = ["lender", "borrower", "admin"];

function userPublic(doc) {
  return {
    id: doc._id.toString(),
    firstName: doc.firstName,
    lastName: doc.lastName,
    email: doc.email,
    role: doc.role,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function listUsers({ role, search }) {
  const query = {};
  if (role && role !== "ALL" && ROLES.includes(role)) query.role = role;

  let docs = await User.find(query).select("-password").sort({ createdAt: -1 });
  if (search) {
    const s = String(search).toLowerCase();
    docs = docs.filter(
      (d) =>
        d.email.toLowerCase().includes(s) ||
        `${d.firstName} ${d.lastName}`.toLowerCase().includes(s) ||
        d._id.toString().includes(s)
    );
  }
  return docs.map(userPublic);
}

async function countAdmins() {
  return User.countDocuments({ role: "admin" });
}

export async function updateUserRole(admin, id, role) {
  if (!ROLES.includes(role)) fail("Invalid role.", 400);
  if (id === admin.id) fail("You cannot change your own role.", 400);

  const doc = await User.findById(id);
  if (!doc) fail("User not found.", 404);

  // Never remove the last admin.
  if (doc.role === "admin" && role !== "admin") {
    const admins = await countAdmins();
    if (admins <= 1) fail("Cannot change the last admin's role.", 409);
  }

  const previousRole = doc.role;
  doc.role = role;
  await doc.save();
  return { user: userPublic(doc), previousRole };
}

export async function deleteUser(admin, id) {
  if (id === admin.id) fail("You cannot delete your own account.", 400);

  const doc = await User.findById(id);
  if (!doc) fail("User not found.", 404);

  if (doc.role === "admin") {
    const admins = await countAdmins();
    if (admins <= 1) fail("Cannot delete the last admin.", 409);
  }

  await Promise.all([
    User.deleteOne({ _id: id }),
    Financial.deleteOne({ user: id }),
  ]);
  return { id, deleted: true };
}

// Mask sensitive financial identifiers for display.
function maskAccount(acc) {
  if (!acc) return null;
  const s = String(acc);
  return s.length <= 4 ? "****" : `****${s.slice(-4)}`;
}
function maskPan(pan) {
  if (!pan) return null;
  const s = String(pan);
  if (s.length <= 4) return "****";
  return `${s.slice(0, 2)}****${s.slice(-2)}`;
}
function maskIfsc(v) {
  if (!v) return null;
  const s = String(v);
  return s.length <= 4 ? "****" : `${s.slice(0, 4)}****`;
}

function fundingStatusOf(doc) {
  const requested = Number(doc.requestedAmount) || 0;
  const funded = Number(doc.fundedAmount) || 0;
  if (requested > 0 && funded >= requested) return "FULLY_FUNDED";
  if (funded > 0) return "PARTIALLY_FUNDED";
  return "NOT_FUNDED";
}

// Detailed view of a single user for admin, including financials, role-specific
// status, and an AI advisory where a model fits (borrower affordability/default,
// lender overview). Sensitive identifiers are masked.
export async function userDetails(admin, id) {
  const doc = await User.findById(id).select("-password");
  if (!doc) fail("User not found.", 404);

  const fin = await Financial.findOne({ user: id }).lean();

  const financial = fin
    ? {
        employmentType: fin.employmentType ?? null,
        companyName: fin.companyName ?? null,
        monthlyIncome: fin.monthlyIncome ?? null,
        otherIncome: fin.otherIncome ?? null,
        monthlyExpenses: fin.monthlyExpenses ?? null,
        existingLoans: fin.existingLoans ?? null,
        existingEmi: fin.existingEmi ?? null,
        workExperience: fin.workExperience ?? null,
        kycStatus: fin.kycStatus ?? null,
        panNumber: maskPan(fin.panNumber),
        bankName: fin.bankName ?? null,
        accountNumber: maskAccount(fin.accountNumber),
        ifsc: maskIfsc(fin.ifsc),
        availableBudget: fin.availableBudget ?? null,
        minInvestment: fin.minInvestment ?? null,
        maxInvestment: fin.maxInvestment ?? null,
        preferredDuration: fin.preferredDuration ?? null,
        riskLevel: fin.riskLevel ?? null,
        expectedReturn: fin.expectedReturn ?? null,
      }
    : null;

  let roleData = null;
  let ai = null;

  if (doc.role === "borrower") {
    const loans = await LoanApplication.find({ borrowerId: id }).sort({ createdAt: -1 });
    const loanList = loans.map((l) => ({
      id: l._id.toString(),
      requestedAmount: round(l.requestedAmount),
      interestRate: l.interestRate,
      tenureMonths: l.tenureMonths,
      monthlyEMI: round(l.monthlyEMI),
      status: l.status,
      fundingStatus: fundingStatusOf(l),
      fundedAmount: round(l.fundedAmount || 0),
      repaymentStatus: l.repaymentStatus,
      createdAt: l.createdAt,
    }));
    const latest = loans[0] || null;
    const monthlyIncome = fin?.monthlyIncome || 0;
    const otherIncome = fin?.otherIncome || 0;
    const totalMonthlyIncome = monthlyIncome + otherIncome;
    const existingEmi = fin?.existingEmi || 0;
    const monthlyExpenses = fin?.monthlyExpenses || 0;
    const proposedEmi = latest ? latest.monthlyEMI : 0;
    const totalDebt = existingEmi + proposedEmi;
    roleData = {
      kind: "borrower",
      loans: loanList,
      loanCount: loans.length,
      approvedCount: loans.filter((l) => l.status === "APPROVED").length,
      affordability:
        totalMonthlyIncome > 0
          ? {
              totalMonthlyIncome: round(totalMonthlyIncome),
              existingEmi: round(existingEmi),
              proposedEmi: round(proposedEmi),
              totalDebt: round(totalDebt),
              monthlyExpenses: round(monthlyExpenses),
              remaining: round(totalMonthlyIncome - monthlyExpenses - totalDebt),
              dti: round((totalDebt / totalMonthlyIncome) * 100),
            }
          : null,
    };

    // AI affordability / default-risk model fits a borrower with a loan + profile.
    if (fin && latest) {
      try {
        const adv = await requestAdvisory({
          kind: "borrower",
          data: {
            financial: {
              monthly_income: fin.monthlyIncome ?? null,
              other_income: fin.otherIncome ?? null,
              monthly_expenses: fin.monthlyExpenses ?? null,
              existing_emi: fin.existingEmi ?? null,
              existing_loans: fin.existingLoans ?? null,
              work_experience: fin.workExperience ?? null,
              employment_type: fin.employmentType ?? null,
            },
            requested_amount: latest.requestedAmount,
            interest_rate: latest.interestRate,
            tenure_months: latest.tenureMonths,
          },
        });
        ai = adv.advisory;
      } catch {
        ai = null;
      }
    }
  } else if (doc.role === "lender") {
    const investments = await Investment.find({ lenderId: id }).populate(
      "loanApplicationId",
      "requestedAmount status"
    );
    const active = investments.filter((i) => i.investmentStatus === "ACTIVE");
    const totalInvested = active.reduce((s, i) => s + (i.investedAmount || 0), 0);
    roleData = {
      kind: "lender",
      investmentCount: investments.length,
      activeInvestments: active.length,
      completedInvestments: investments.filter((i) => i.investmentStatus === "COMPLETED").length,
      totalInvested: round(totalInvested),
      availableBudget: fin?.availableBudget ?? null,
      remainingBudget:
        fin?.availableBudget != null ? round(fin.availableBudget - totalInvested) : null,
      investments: investments.map((i) => ({
        id: i._id.toString(),
        loanApplicationId: i.loanApplicationId?._id?.toString() || null,
        investedAmount: round(i.investedAmount),
        interestRate: i.interestRate,
        investmentStatus: i.investmentStatus,
        createdAt: i.createdAt,
      })),
    };

    // AI lender overview fits when preferences exist.
    if (fin) {
      try {
        const adv = await requestAdvisory({
          kind: "lender_overview",
          data: {
            preferences: {
              available_budget: fin.availableBudget ?? null,
              min_investment: fin.minInvestment ?? null,
              max_investment: fin.maxInvestment ?? null,
              preferred_duration: fin.preferredDuration ?? null,
              risk_level: fin.riskLevel ?? null,
              expected_return: fin.expectedReturn ?? null,
            },
            recommendations: [],
          },
        });
        ai = adv.advisory;
      } catch {
        ai = null;
      }
    }
  } else {
    roleData = { kind: "admin" };
  }

  return {
    user: userPublic(doc),
    financial,
    roleData,
    ai,
    aiNote: "AI output is advisory only and does not decide approvals.",
  };
}