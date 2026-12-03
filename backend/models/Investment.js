import mongoose from "mongoose";

const investmentSchema = new mongoose.Schema(
  {
    lenderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    loanApplicationId: { type: mongoose.Schema.Types.ObjectId, ref: "LoanApplication", required: true, index: true },
    borrowerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    investedAmount: { type: Number, required: true },
    interestRate: { type: Number, required: true },
    tenureMonths: { type: Number, required: true },
    investmentStatus: { type: String, enum: ["ACTIVE", "COMPLETED", "CANCELLED"], default: "ACTIVE" },
  },
  { timestamps: true }
);

export default mongoose.model("Investment", investmentSchema, "investments");