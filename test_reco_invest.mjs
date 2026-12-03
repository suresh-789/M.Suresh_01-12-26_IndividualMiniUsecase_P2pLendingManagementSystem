// Proves the invest() path re-validates all limits independently of recommendations.
// A recommendation never authorizes an investment. Run: node test_reco_invest.mjs
import "dotenv/config";
import { connectDB } from "./backend/config/db.js";
import LoanApplication from "./backend/models/LoanApplication.js";
import Investment from "./backend/models/Investment.js";
import User from "./backend/models/User.js";
import * as lenderService from "./backend/services/lender.service.js";

const LENDER_EMAIL = "lender@gmail.com";
const BORROWER_ID = "6b1026b827078008a656ed9c";
let tempId = null;
let pass = 0, fail = 0;
const check = (n, c, d = "") => { c ? (pass++, console.log("PASS ", n)) : (fail++, console.log("FAIL ", n, d)); };

async function main() {
  await connectDB(process.env.MONGO_URI);
  const lender = await User.findOne({ email: LENDER_EMAIL });
  const lenderObj = { id: lender._id.toString(), role: "lender" };

  const doc = await LoanApplication.create({
    borrowerId: BORROWER_ID, requestedAmount: 300000, loanPurpose: "__TEMP_RECO_INVEST__",
    interestRate: 12, tenureMonths: 15, monthlyEMI: 7200, totalInterest: 8000,
    totalRepayment: 308000, fundedAmount: 0, repaymentStatus: "PENDING", status: "APPROVED",
  });
  tempId = doc._id.toString();

  // 1. Below minimum (10000) -> rejected (400)
  try { await lenderService.invest(lenderObj, { loanApplicationId: tempId, amount: 5000 }); check("below min rejected", false); }
  catch (e) { check("below min rejected", e.status === 400, e.message); }

  // 2. Exceeds remaining unfunded (300000) -> rejected (400)
  try { await lenderService.invest(lenderObj, { loanApplicationId: tempId, amount: 400000 }); check("exceeds remaining rejected", false); }
  catch (e) { check("exceeds remaining rejected", e.status === 400, e.message); }

  // 3. Exceeds available budget (150000) but within remaining -> rejected (400)
  try { await lenderService.invest(lenderObj, { loanApplicationId: tempId, amount: 160000 }); check("exceeds budget rejected", false); }
  catch (e) { check("exceeds budget rejected", e.status === 400, e.message); }

  // 4. Valid amount within all limits -> accepted
  const res = await lenderService.invest(lenderObj, { loanApplicationId: tempId, amount: 50000 });
  check("valid invest accepted", res?.investment?.investedAmount === 50000);
  check("funding updated", res?.funding?.fundedAmount === 50000, JSON.stringify(res?.funding));

  // 5. Re-invest beyond remaining (now 250000 left) but within budget? 200000<=remaining -> ok; use 260000 -> rejected
  try { await lenderService.invest(lenderObj, { loanApplicationId: tempId, amount: 260000 }); check("re-invest beyond remaining rejected", false); }
  catch (e) { check("re-invest beyond remaining rejected", e.status === 400, e.message); }

  // Cleanup: remove temp investment + temp loan so no residue remains.
  await Investment.deleteMany({ loanApplicationId: tempId });
  await LoanApplication.deleteOne({ _id: tempId });
  tempId = null;

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

main().catch(async (e) => { console.error(e); if (tempId) { await Investment.deleteMany({ loanApplicationId: tempId }).catch(()=>{}); await LoanApplication.deleteOne({ _id: tempId }).catch(()=>{}); } process.exit(1); });