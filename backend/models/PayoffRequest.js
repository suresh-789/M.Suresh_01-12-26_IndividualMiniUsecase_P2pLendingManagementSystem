import mongoose from "mongoose";

const payoffRequestSchema = new mongoose.Schema(
  {
    borrowerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    loanApplicationId: { type: mongoose.Schema.Types.ObjectId, ref: "LoanApplication", required: true, index: true },
    type: { type: String, enum: ["FULL", "PARTIAL"], required: true },
    requestedAmount: { type: Number, required: true },
    note: { type: String, default: "" },
    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED", "PAID"],
      default: "PENDING",
      index: true,
    },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    decidedAt: { type: Date, default: null },
    decisionNote: { type: String, default: "" },
    paidAmount: { type: Number, default: 0 },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

payoffRequestSchema.index({ loanApplicationId: 1, status: 1 });

export default mongoose.model("PayoffRequest", payoffRequestSchema, "payoff_requests");