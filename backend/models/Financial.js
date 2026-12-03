import mongoose from "mongoose";

const financialSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    role: { type: String, enum: ["lender", "borrower"], required: true },

    panNumber: { type: String, trim: true, uppercase: true },

    bankName: { type: String, trim: true },
    accountNumber: { type: String, trim: true },
    ifsc: { type: String, trim: true, uppercase: true },

    employmentType: { type: String, enum: ["salaried", "self-employed", "business"] },
    companyName: { type: String, trim: true },
    monthlyIncome: { type: Number },
    workExperience: { type: Number },
    otherIncome: { type: Number },

    monthlyExpenses: { type: Number },
    existingLoans: { type: Number },
    existingEmi: { type: Number },

    occupation: { type: String, trim: true },
    investmentExperience: { type: String, trim: true },
    availableBudget: { type: Number },

    minInvestment: { type: Number },
    maxInvestment: { type: Number },
    preferredDuration: { type: Number },
    riskLevel: { type: String, enum: ["low", "medium", "high"] },
    expectedReturn: { type: String, trim: true },

    kycStatus: { type: String, enum: ["pending", "verified", "rejected"], default: "pending" },
  },
  { timestamps: true }
);

export default mongoose.model("Financial", financialSchema);