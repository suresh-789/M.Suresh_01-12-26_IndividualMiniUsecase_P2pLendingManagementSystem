import Conversation from "../models/Conversation.js";
import Financial from "../models/Financial.js";
import * as loanService from "./loan.service.js";
import * as repaymentService from "./repayment.service.js";
import * as lenderService from "./lender.service.js";
import * as adminService from "./admin.service.js";
import { requestChat } from "./aiClient.js";

function fail(message, status) {
  throw Object.assign(new Error(message), { status });
}

const MAX_MESSAGE_LEN = 2000;

// Build a role-scoped context using ONLY data the authenticated user is allowed to see.
// Secrets (PAN, bank name, account number, IFSC) are never included.
async function buildContext(user) {
  if (user.role === "borrower") {
    const [loans, fin, repayments] = await Promise.all([
      loanService.listByUser(user),
      Financial.findOne({ user: user.id }).lean(),
      repaymentService.borrowerList(user),
    ]);
    return {
      financial: fin
        ? {
            monthly_income: fin.monthlyIncome ?? null,
            other_income: fin.otherIncome ?? null,
            monthly_expenses: fin.monthlyExpenses ?? null,
            existing_emi: fin.existingEmi ?? null,
            existing_loans: fin.existingLoans ?? null,
            work_experience: fin.workExperience ?? null,
            employment_type: fin.employmentType ?? null,
          }
        : null,
      loans: loans.map((l) => ({
        id: l.id,
        requested_amount: l.requestedAmount,
        interest_rate: l.interestRate,
        tenure_months: l.tenureMonths,
        monthly_emi: l.monthlyEMI,
        total_interest: l.totalInterest,
        total_repayment: l.totalRepayment,
        status: l.status,
        explanation: l.explanation,
      })),
      repayments: repayments.map((r) => ({
        loan_id: r.loan.id,
        monthly_emi: r.loan.monthlyEMI,
        repayment_status: r.loan.repaymentStatus,
        summary: r.summary,
      })),
    };
  }

  if (user.role === "lender") {
    const [portfolio, investments, recos] = await Promise.all([
      lenderService.portfolio(user),
      lenderService.listInvestments(user),
      lenderService.recommendations(user),
    ]);
    return {
      preferences: recos.lenderPreferences,
      portfolio: {
        total_invested: portfolio.totalInvested,
        remaining_budget: portfolio.remainingBudget,
        available_budget: portfolio.availableBudget,
        active_investments: portfolio.activeInvestments,
        completed_investments: portfolio.completedInvestments,
        percent_budget_allocated: portfolio.percentBudgetAllocated,
        distinct_loan_applications: portfolio.distinctLoanApplications,
      },
      investments: investments.map((i) => ({
        id: i.id,
        loan_application_id: i.loanApplicationId,
        invested_amount: i.investedAmount,
        interest_rate: i.interestRate,
        tenure_months: i.tenureMonths,
        status: i.investmentStatus,
        funding_status: i.funding.fundingStatus,
        funding_percent: i.funding.fundingPercent,
      })),
      recommendations: recos.recommendations.map((r) => ({
        application_id: r.application_id,
        match_score: r.match_score,
        recommended_investment: r.recommended_investment,
        predicted_default_probability: r.predicted_default_probability,
        predicted_risk_category: r.predicted_risk_category,
        funding_status: r.funding_status,
        explanation: r.explanation,
      })),
    };
  }

  // admin
  const [stats, applications] = await Promise.all([
    adminService.stats(),
    adminService.list({}),
  ]);
  return {
    stats,
    applications: applications.map((a) => ({
      id: a.id,
      requested_amount: a.requestedAmount,
      loan_purpose: a.loanPurpose,
      interest_rate: a.interestRate,
      tenure_months: a.tenureMonths,
      status: a.status,
      borrower_name: a.borrowerName,
    })),
  };
}

export async function handleMessage(user, message) {
  const text = String(message ?? "").trim();
  if (!text) fail("Message cannot be empty.", 400);
  if (text.length > MAX_MESSAGE_LEN) fail(`Message exceeds ${MAX_MESSAGE_LEN} characters.`, 400);

  const context = await buildContext(user);

  // Reuse the user's most recent conversation for continuity (ownership already enforced).
  let convo = await Conversation.findOne({ user: user.id, role: user.role }).sort({ updatedAt: -1 });
  const history = convo ? convo.messages.slice(-8).map((m) => ({ role: m.role, content: m.content })) : [];

  let ai;
  try {
    ai = await requestChat({ role: user.role, message: text, context, history });
  } catch (err) {
    fail(`AI chat service unavailable: ${err.message}`, 503);
  }

  const sources = Array.isArray(ai.sources) ? ai.sources : [];

  if (!convo) {
    convo = new Conversation({ user: user.id, role: user.role, title: text.slice(0, 60), messages: [] });
  }
  convo.messages.push({ role: "user", content: text });
  convo.messages.push({ role: "assistant", content: ai.reply, sources });
  await convo.save();

  return {
    reply: ai.reply,
    role: user.role.toUpperCase(),
    sources,
    llm_configured: Boolean(ai.llm_configured),
    conversation_id: convo._id.toString(),
  };
}

export async function listConversations(user) {
  const docs = await Conversation.find({ user: user.id }).sort({ updatedAt: -1 }).lean();
  return docs.map((d) => ({
    id: d._id.toString(),
    title: d.title,
    role: d.role,
    message_count: d.messages.length,
    updatedAt: d.updatedAt,
  }));
}

export async function getConversation(user, id) {
  const doc = await Conversation.findOne({ _id: id, user: user.id }).lean();
  if (!doc) fail("Conversation not found.", 404);
  return {
    id: doc._id.toString(),
    title: doc.title,
    role: doc.role,
    messages: doc.messages.map((m) => ({ role: m.role, content: m.content, sources: m.sources || [] })),
  };
}

export async function deleteConversation(user, id) {
  const res = await Conversation.deleteOne({ _id: id, user: user.id });
  if (!res.deletedCount) fail("Conversation not found.", 404);
  return { deleted: true };
}