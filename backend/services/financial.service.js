import Financial from "../models/Financial.js";
import User from "../models/User.js";

function fail(message, status) {
  throw Object.assign(new Error(message), { status });
}

function toPublic(doc) {
  return {
    id: doc._id.toString(),
    userId: doc.user.toString(),
    role: doc.role,
    panNumber: doc.panNumber,
    bankName: doc.bankName,
    accountNumber: doc.accountNumber,
    ifsc: doc.ifsc,
    employmentType: doc.employmentType,
    companyName: doc.companyName,
    monthlyIncome: doc.monthlyIncome,
    workExperience: doc.workExperience,
    otherIncome: doc.otherIncome,
    monthlyExpenses: doc.monthlyExpenses,
    existingLoans: doc.existingLoans,
    existingEmi: doc.existingEmi,
    occupation: doc.occupation,
    investmentExperience: doc.investmentExperience,
    availableBudget: doc.availableBudget,
    minInvestment: doc.minInvestment,
    maxInvestment: doc.maxInvestment,
    preferredDuration: doc.preferredDuration,
    riskLevel: doc.riskLevel,
    expectedReturn: doc.expectedReturn,
    kycStatus: doc.kycStatus,
  };
}

function num(v) {
  return v === "" || v === undefined || v === null ? undefined : Number(v);
}

export async function saveFinancial({ userId, role, ...data }) {
  if (!userId) fail("User is required.", 400);

  const user = await User.findById(userId);
  if (!user) fail("User not found.", 404);
  if (user.role !== role) fail("Role mismatch.", 400);
  if (!["lender", "borrower"].includes(role)) {
    fail("Financial details are only required for lenders and borrowers.", 400);
  }

  const payload = { user: userId, role };

  if (!data.bankName || !data.accountNumber || !data.ifsc) {
    fail("Bank details (name, account number, IFSC) are required.", 400);
  }
  payload.bankName = data.bankName;
  payload.accountNumber = data.accountNumber;
  payload.ifsc = data.ifsc;
  payload.panNumber = data.panNumber || "";

  if (role === "borrower") {
    if (!data.employmentType || !data.companyName || data.monthlyIncome == null) {
      fail("Borrower requires employment type, company name, and monthly income.", 400);
    }
    payload.employmentType = data.employmentType;
    payload.companyName = data.companyName;
    payload.monthlyIncome = num(data.monthlyIncome);
    payload.workExperience = num(data.workExperience);
    payload.otherIncome = num(data.otherIncome);
    payload.monthlyExpenses = num(data.monthlyExpenses);
    payload.existingLoans = num(data.existingLoans);
    payload.existingEmi = num(data.existingEmi);
  } else {
    if (!data.occupation || data.availableBudget == null) {
      fail("Lender requires occupation and available investment budget.", 400);
    }
    payload.occupation = data.occupation;
    payload.monthlyIncome = num(data.monthlyIncome);
    payload.investmentExperience = data.investmentExperience || "";
    payload.availableBudget = num(data.availableBudget);
    payload.minInvestment = num(data.minInvestment);
    payload.maxInvestment = num(data.maxInvestment);
    payload.preferredDuration = num(data.preferredDuration);
    payload.riskLevel = data.riskLevel || "medium";
    payload.expectedReturn = data.expectedReturn || "";
  }

  const doc = await Financial.findOneAndUpdate(
    { user: userId },
    { $set: payload },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return toPublic(doc);
}

export async function getFinancial(userId) {
  const doc = await Financial.findOne({ user: userId });
  return doc ? toPublic(doc) : null;
}