import mongoose from "mongoose";

const decisionSchema = new mongoose.Schema(
  {
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    previousStatus: { type: String, required: true },
    newStatus: { type: String, required: true },
    reason: { type: String, required: true, trim: true },
    decidedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const loanApplicationSchema = new mongoose.Schema(
  {
    borrowerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    requestedAmount: { type: Number, required: true },
    loanPurpose: { type: String, required: true, trim: true },
    interestRate: { type: Number, required: true },
    tenureMonths: { type: Number, required: true },
    monthlyEMI: { type: Number, required: true },
    totalInterest: { type: Number, required: true },
    totalRepayment: { type: Number, required: true },
    fundedAmount: { type: Number, default: 0 },
    repaymentStatus: { type: String, enum: ["PENDING", "ACTIVE", "COMPLETED"], default: "PENDING" },
    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED", "ADDITIONAL_INFO_REQUIRED"],
      default: "PENDING",
    },
    decisionHistory: { type: [decisionSchema], default: [] },
    lastUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

export default mongoose.model("LoanApplication", loanApplicationSchema, "loanapplications");