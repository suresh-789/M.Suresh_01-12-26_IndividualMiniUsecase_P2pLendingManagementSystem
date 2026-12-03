import Repayment from "../models/Repayment.js";
import LoanApplication from "../models/LoanApplication.js";
import Investment from "../models/Investment.js";
import mongoose from "mongoose";

function fail(message, status) {
  throw Object.assign(new Error(message), { status });
}

function round(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

// Sub-rupee tolerance: paying the displayed (whole-rupee) EMI should close the
// installment even though the exact EMI carries paise.
const EPS = 1;

// Effective status derived from due date + paid amount (no stored timers needed).
function effectiveStatus(doc, now = new Date()) {
  const paid = round(doc.paidAmount);
  const emi = round(doc.emiAmount);
  if (emi > 0 && paid >= emi - EPS) return "PAID";
  if (paid > 0) return "PARTIALLY_PAID";
  if (new Date(doc.dueDate) < now) return "OVERDUE";
  if (new Date(doc.dueDate).getTime() - now.getTime() <= 7 * 24 * 3600 * 1000) return "PENDING";
  return "UPCOMING";
}

function repayPublic(doc) {
  const now = new Date();
  const status = effectiveStatus(doc, now);
  return {
    id: doc._id.toString(),
    loanApplicationId: doc.loanApplicationId.toString(),
    installmentNumber: doc.installmentNumber,
    dueDate: doc.dueDate,
    openingBalance: round(doc.openingBalance),
    principalAmount: round(doc.principalAmount),
    interestAmount: round(doc.interestAmount),
    emiAmount: round(doc.emiAmount),
    closingBalance: round(doc.closingBalance),
    paidAmount: round(doc.paidAmount),
    outstandingAmount: status === "PAID" ? 0 : Math.max(round(doc.emiAmount - doc.paidAmount), 0),
    paidDate: doc.paidDate,
    status,
  };
}

// Generate the reducing-balance schedule once per loan. Idempotent via unique index.
export async function ensureSchedule(loan) {
  const existing = await Repayment.findOne({ loanApplicationId: loan._id }).select("_id");
  if (existing) return;

  const P = Number(loan.requestedAmount);
  const N = Number(loan.tenureMonths);
  const R = Number(loan.interestRate) / 12 / 100;
  const emi = round(Number(loan.monthlyEMI));
  const start = loan.createdAt || new Date();

  const rows = [];
  let balance = P;
  for (let i = 1; i <= N; i++) {
    const interest = round(balance * R);
    let principal;
    let emiForMonth = emi;
    if (i === N) {
      principal = round(balance); // clear rounding residual
      emiForMonth = round(principal + interest);
    } else {
      principal = round(emi - interest);
    }
    const closing = round(balance - principal);
    rows.push({
      loanApplicationId: loan._id,
      installmentNumber: i,
      dueDate: addMonths(start, i),
      openingBalance: round(balance),
      principalAmount: principal,
      interestAmount: interest,
      emiAmount: emiForMonth,
      closingBalance: Math.max(closing, 0),
      paidAmount: 0,
      paidDate: null,
      status: "UPCOMING",
    });
    balance = closing;
    if (balance <= 0) break;
  }

  if (rows.length) {
    try {
      await Repayment.insertMany(rows, { ordered: false });
    } catch (err) {
      if (err.code !== 11000) throw err; // ignore duplicate-key race
    }
  }
}

async function fullyFundedLoansForBorrower(userId) {
  return LoanApplication.find({ borrowerId: userId }).sort({ createdAt: -1 });
}

function summarize(rows) {
  const now = new Date();
  let paid = 0, pending = 0, overdue = 0, totalPaid = 0, remainingAmount = 0;
  for (const r of rows) {
    const st = effectiveStatus(r, now);
    if (st === "PAID") paid++;
    else if (st === "OVERDUE") overdue++;
    else pending++;
    totalPaid += Number(r.paidAmount) || 0;
    const due = round(r.emiAmount) - round(r.paidAmount);
    if (due > EPS) remainingAmount += due;
  }
  const next = rows
    .filter((r) => effectiveStatus(r, now) !== "PAID")
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))[0];
  return {
    totalInstallments: rows.length,
    paidInstallments: paid,
    pendingInstallments: pending,
    overdueInstallments: overdue,
    paymentsLeft: rows.length - paid,
    totalAmountPaid: round(totalPaid),
    remainingAmount: round(remainingAmount),
    nextDueDate: next ? next.dueDate : null,
    nextEmiAmount: next ? round(next.emiAmount - next.paidAmount) : 0,
  };
}

export async function borrowerList(user) {
  const loans = await fullyFundedLoansForBorrower(user.id);
  const out = [];
  for (const loan of loans) {
    const funded = Number(loan.fundedAmount) >= Number(loan.requestedAmount) && Number(loan.requestedAmount) > 0;
    if (!funded) continue;
    await ensureSchedule(loan);
    const rows = await Repayment.find({ loanApplicationId: loan._id }).sort({ installmentNumber: 1 });
    out.push({
      loan: {
        id: loan._id.toString(),
        requestedAmount: loan.requestedAmount,
        interestRate: loan.interestRate,
        tenureMonths: loan.tenureMonths,
        monthlyEMI: round(loan.monthlyEMI),
        repaymentStatus: loan.repaymentStatus,
      },
      summary: summarize(rows),
    });
  }
  return out;
}

export async function borrowerDetail(user, loanId) {
  const loan = await LoanApplication.findOne({ _id: loanId, borrowerId: user.id });
  if (!loan) fail("Loan not found.", 404);
  if (!(Number(loan.fundedAmount) >= Number(loan.requestedAmount))) {
    fail("Repayment schedule is only available for fully funded loans.", 400);
  }
  await ensureSchedule(loan);
  const rows = await Repayment.find({ loanApplicationId: loan._id }).sort({ installmentNumber: 1 });
  return {
    loan: {
      id: loan._id.toString(),
      requestedAmount: round(loan.requestedAmount),
      interestRate: loan.interestRate,
      tenureMonths: loan.tenureMonths,
      monthlyEMI: round(loan.monthlyEMI),
      repaymentStatus: loan.repaymentStatus,
    },
    summary: summarize(rows),
    installments: rows.map(repayPublic),
    note: "Payments are simulated. No real funds are transferred.",
  };
}

export async function pay(user, repaymentId, amount) {
  let amt = round(amount);
  if (!amt || amt <= 0) fail("Payment amount must be positive.", 400);

  const rep = await Repayment.findById(repaymentId);
  if (!rep) fail("Installment not found.", 404);

  const loan = await LoanApplication.findOne({ _id: rep.loanApplicationId, borrowerId: user.id });
  if (!loan) fail("Installment not found.", 404);

  const outstanding = round(rep.emiAmount - rep.paidAmount);
  if (outstanding <= 0) fail("Installment is already fully paid.", 409);
  if (amt > outstanding) fail("Payment exceeds outstanding installment amount.", 400);
  // Paying the displayed (whole-rupee) EMI closes the installment: absorb the
  // sub-rupee residual instead of leaving it PARTIALLY_PAID.
  if (outstanding - amt <= EPS) amt = outstanding;

  // Atomic guard prevents overpayment across concurrent requests.
  const updated = await Repayment.findOneAndUpdate(
    {
      _id: repaymentId,
      $expr: { $lte: [{ $add: [{ $ifNull: ["$paidAmount", 0] }, amt] }, { $add: ["$emiAmount", 0.01] }] },
    },
    { $inc: { paidAmount: amt }, $set: { paidDate: new Date() } },
    { new: true }
  );
  if (!updated) fail("Installment is already fully paid.", 409);

  if (round(updated.paidAmount) >= round(updated.emiAmount) - EPS) {
    updated.status = "PAID";
    await updated.save();
  } else {
    updated.status = "PARTIALLY_PAID";
    await updated.save();
  }

  // Completion only when every installment of the loan is fully paid.
  const allRows = await Repayment.find({ loanApplicationId: loan._id });
  const remaining = allRows.filter((r) => round(r.paidAmount) < round(r.emiAmount) - EPS).length;
  if (remaining === 0) {
    loan.repaymentStatus = "COMPLETED";
    await loan.save();
    await Investment.updateMany(
      { loanApplicationId: loan._id, investmentStatus: "ACTIVE" },
      { $set: { investmentStatus: "COMPLETED" } }
    );
  } else if (loan.repaymentStatus === "PENDING") {
    loan.repaymentStatus = "ACTIVE";
    await loan.save();
  }

  return { installment: repayPublic(updated), loanRepaymentStatus: loan.repaymentStatus };
}

export async function adminList({ status, search }) {
  const query = {};
  if (status && status !== "ALL") query.status = status;
  if (search) query.loanApplicationId = search;
  const rows = await Repayment.find(query).sort({ loanApplicationId: 1, installmentNumber: 1 });
  return rows.map(repayPublic);
}

export async function adminStats() {
  const rows = await Repayment.find({});
  const now = new Date();
  let paid = 0, pending = 0, overdue = 0, totalRecorded = 0, outstanding = 0;
  const loanIds = new Set();
  for (const r of rows) {
    loanIds.add(r.loanApplicationId.toString());
    const st = effectiveStatus(r, now);
    if (st === "PAID") paid++;
    else if (st === "OVERDUE") overdue++;
    else pending++;
    totalRecorded += Number(r.paidAmount) || 0;
    outstanding += Number(r.emiAmount) - Number(r.paidAmount) || 0;
  }
  return {
    totalFundedLoans: loanIds.size,
    totalInstallments: rows.length,
    paidInstallments: paid,
    pendingInstallments: pending,
    overdueInstallments: overdue,
    totalRepaymentRecorded: round(totalRecorded),
    outstandingPrincipal: round(outstanding),
  };
}

export async function adminDetail(id) {
  const rep = await Repayment.findById(id);
  if (!rep) fail("Installment not found.", 404);
  return repayPublic(rep);
}

export async function lenderList(user) {
  const investments = await Investment.find({ lenderId: user.id, investmentStatus: { $in: ["ACTIVE", "COMPLETED"] } });
  const out = [];
  for (const inv of investments) {
    const loan = await LoanApplication.findById(inv.loanApplicationId);
    if (!loan) continue;
    const funded = Number(loan.fundedAmount) || 0;
    const share = funded > 0 ? Number(inv.investedAmount) / funded : 0;

    let rows = await Repayment.find({ loanApplicationId: loan._id }).sort({ installmentNumber: 1 });
    if (rows.length === 0 && funded >= Number(loan.requestedAmount)) {
      await ensureSchedule(loan);
      rows = await Repayment.find({ loanApplicationId: loan._id }).sort({ installmentNumber: 1 });
    }

    let recordedShare = 0;
    let outstandingShare = 0;
    for (const r of rows) {
      recordedShare += (Number(r.paidAmount) || 0) * share;
      outstandingShare += (Number(r.emiAmount) - Number(r.paidAmount) || 0) * share;
    }

    out.push({
      investmentId: inv._id.toString(),
      loanApplicationId: loan._id.toString(),
      investedAmount: round(inv.investedAmount),
      investmentStatus: inv.investmentStatus,
      totalFunded: round(funded),
      proportionalShare: round(share * 100),
      recordedShare: round(recordedShare),
      outstandingShare: round(outstandingShare),
      installmentCount: rows.length,
    });
  }
  return out;
}

export async function lenderDetail(user, investmentId) {
  const inv = await Investment.findOne({ _id: investmentId, lenderId: user.id });
  if (!inv) fail("Investment not found.", 404);
  const loan = await LoanApplication.findById(inv.loanApplicationId);
  if (!loan) fail("Loan not found.", 404);
  const funded = Number(loan.fundedAmount) || 0;
  const share = funded > 0 ? Number(inv.investedAmount) / funded : 0;

  let rows = await Repayment.find({ loanApplicationId: loan._id }).sort({ installmentNumber: 1 });
  if (rows.length === 0 && funded >= Number(loan.requestedAmount)) {
    await ensureSchedule(loan);
    rows = await Repayment.find({ loanApplicationId: loan._id }).sort({ installmentNumber: 1 });
  }

  const schedule = rows.map((r) => ({
    installmentNumber: r.installmentNumber,
    dueDate: r.dueDate,
    emiAmount: round(r.emiAmount),
    borrowerPaid: round(r.paidAmount),
    lenderShare: round(Number(r.paidAmount) * share),
    outstandingShare: round((Number(r.emiAmount) - Number(r.paidAmount)) * share),
    status: effectiveStatus(r),
  }));

  return {
    investmentId: inv._id.toString(),
    loanApplicationId: loan._id.toString(),
    investedAmount: round(inv.investedAmount),
    totalFunded: round(funded),
    proportionalSharePercent: round(share * 100),
    investmentStatus: inv.investmentStatus,
    schedule,
    note: "Values are proportional simulated allocations, not actual money received.",
  };
}