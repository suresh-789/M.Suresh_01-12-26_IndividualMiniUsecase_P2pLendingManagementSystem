import mongoose from "mongoose";

const repaymentSchema = new mongoose.Schema(
  {
    loanApplicationId: { type: mongoose.Schema.Types.ObjectId, ref: "LoanApplication", required: true, index: true },
    installmentNumber: { type: Number, required: true },
    dueDate: { type: Date, required: true },
    openingBalance: { type: Number, required: true },
    principalAmount: { type: Number, required: true },
    interestAmount: { type: Number, required: true },
    emiAmount: { type: Number, required: true },
    closingBalance: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    paidDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ["UPCOMING", "PENDING", "PAID", "PARTIALLY_PAID", "OVERDUE"],
      default: "UPCOMING",
    },
  },
  { timestamps: true }
);

repaymentSchema.index({ loanApplicationId: 1, installmentNumber: 1 }, { unique: true });

export default mongoose.model("Repayment", repaymentSchema, "repayments");