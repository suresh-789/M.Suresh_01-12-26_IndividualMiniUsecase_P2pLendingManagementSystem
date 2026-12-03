import PayoffRequest from "../models/PayoffRequest.js";
import Repayment from "../models/Repayment.js";
import LoanApplication from "../models/LoanApplication.js";
import Investment from "../models/Investment.js";
import { ensureSchedule } from "./repayment.service.js";

function fail(message, status) {
  throw Object.assign(new Error(message), { status });
}

function round(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

// Sub-rupee tolerance matching repayment.service (whole-rupee display closes).
const EPS = 1;

async function outstandingForLoan(loanId) {
  const rows = await Repayment.find({ loanApplicationId: loanId }).sort({ installmentNumber: 1 });
  let outstanding = 0;
  for (const r of rows) {
    const due = round(r.emiAmount) - round(r.paidAmount);
    if (due > EPS) outstanding += due;
  }
  return { rows, outstanding: round(outstanding) };
}

function publicRequest(doc) {
  return {
    id: doc._id.toString(),
    loanApplicationId: doc.loanApplicationId.toString(),
    borrowerId: doc.borrowerId.toString(),
    type: doc.type,
    requestedAmount: round(doc.requestedAmount),
    note: doc.note || "",
    status: doc.status,
    decidedBy: doc.decidedBy ? doc.decidedBy.toString() : null,
    decidedAt: doc.decidedAt,
    decisionNote: doc.decisionNote || "",
    paidAmount: round(doc.paidAmount),
    paidAt: doc.paidAt,
    createdAt: doc.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Borrower
// ---------------------------------------------------------------------------

export async function borrowerCreate(user, { loanId, type, amount, note }) {
  const loan = await LoanApplication.findOne({ _id: loanId, borrowerId: user.id });
  if (!loan) fail("Loan not found.", 404);
  if (loan.repaymentStatus === "COMPLETED") fail("This loan is already fully repaid.", 409);
  if (!(Number(loan.fundedAmount) >= Number(loan.requestedAmount))) {
    fail("You can only prepay a fully funded loan.", 400);
  }

  const t = String(type || "").toUpperCase();
  if (t !== "FULL" && t !== "PARTIAL") fail("Type must be FULL or PARTIAL.", 400);

  await ensureSchedule(loan);
  const { outstanding } = await outstandingForLoan(loan._id);
  if (outstanding <= 0) fail("There is no outstanding balance to pay.", 409);

  const existing = await PayoffRequest.findOne({ loanApplicationId: loan._id, status: "PENDING" });
  if (existing) fail("You already have a pending payoff request for this loan.", 409);

  let requestedAmount;
  if (t === "FULL") {
    requestedAmount = outstanding;
  } else {
    requestedAmount = round(amount);
    if (!requestedAmount || requestedAmount <= 0) fail("Enter a positive amount.", 400);
    if (requestedAmount > outstanding) fail("Amount exceeds the outstanding balance.", 400);
  }

  const doc = await PayoffRequest.create({
    borrowerId: user.id,
    loanApplicationId: loan._id,
    type: t,
    requestedAmount,
    note: String(note || "").slice(0, 500),
    status: "PENDING",
  });

  return { request: publicRequest(doc), outstandingBefore: outstanding };
}

export async function borrowerListRequests(user) {
  const docs = await PayoffRequest.find({ borrowerId: user.id }).sort({ createdAt: -1 });
  return docs.map(publicRequest);
}

export async function borrowerPay(user, requestId) {
  const req = await PayoffRequest.findOne({ _id: requestId, borrowerId: user.id });
  if (!req) fail("Payoff request not found.", 404);
  if (req.status !== "APPROVED") fail("The lender has not approved this request yet.", 409);
  if (req.status === "PAID") fail("This request is already paid.", 409);

  const loan = await LoanApplication.findOne({ _id: req.loanApplicationId, borrowerId: user.id });
  if (!loan) fail("Loan not found.", 404);

  await ensureSchedule(loan);
  const { rows, outstanding } = await outstandingForLoan(loan._id);
  if (outstanding <= 0) fail("There is no outstanding balance to pay.", 409);

  // FULL pays whatever is actually outstanding (may differ slightly from request).
  const payAmount = req.type === "FULL" ? outstanding : Math.min(round(req.requestedAmount), outstanding);

  // Apply the payment across unpaid installments, earliest first (prepayment).
  let remaining = payAmount;
  for (const r of rows) {
    if (remaining <= 0) break;
    const due = round(r.emiAmount) - round(r.paidAmount);
    if (due <= EPS) continue;
    const applied = round(Math.min(due, remaining));
    r.paidAmount = round(r.paidAmount + applied);
    r.paidDate = new Date();
    r.status = r.paidAmount >= round(r.emiAmount) - EPS ? "PAID" : "PARTIALLY_PAID";
    await r.save();
    remaining = round(remaining - applied);
  }

  req.status = "PAID";
  req.paidAmount = payAmount;
  req.paidAt = new Date();
  await req.save();

  // Completion only when every installment is fully paid.
  const allRows = await Repayment.find({ loanApplicationId: loan._id });
  const left = allRows.filter((r) => round(r.paidAmount) < round(r.emiAmount) - EPS).length;
  if (left === 0) {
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

  const after = await outstandingForLoan(loan._id);
  return {
    request: publicRequest(req),
    paidAmount: payAmount,
    remainingBalance: after.outstanding,
    loanRepaymentStatus: loan.repaymentStatus,
  };
}

// ---------------------------------------------------------------------------
// Lender
// ---------------------------------------------------------------------------

async function assertLenderInLoan(user, loanId) {
  const inv = await Investment.findOne({ lenderId: user.id, loanApplicationId: loanId });
  if (!inv) fail("You have not invested in this loan.", 403);
  return inv;
}

export async function lenderListRequests(user) {
  const investments = await Investment.find({ lenderId: user.id }).select("loanApplicationId");
  const loanIds = investments.map((i) => i.loanApplicationId);
  if (loanIds.length === 0) return [];
  const docs = await PayoffRequest.find({ loanApplicationId: { $in: loanIds } }).sort({ createdAt: -1 });
  return docs.map(publicRequest);
}

export async function lenderDecide(user, requestId, { status, reason }) {
  const req = await PayoffRequest.findById(requestId);
  if (!req) fail("Payoff request not found.", 404);
  await assertLenderInLoan(user, req.loanApplicationId);

  if (req.status !== "PENDING") fail("This request has already been processed.", 409);

  const s = String(status || "").toUpperCase();
  if (s !== "APPROVED" && s !== "REJECTED") fail("Status must be APPROVED or REJECTED.", 400);
  const note = String(reason || "").trim();
  if (s === "REJECTED" && !note) fail("A reason is required when rejecting.", 400);

  req.status = s;
  req.decidedBy = user.id;
  req.decidedAt = new Date();
  req.decisionNote = note.slice(0, 500);
  await req.save();

  return { request: publicRequest(req) };
}