// Backend-owned loan policy.
// Limits are decided here and validated on the backend, never fully trusted
// from the client. The borrower may choose an interest rate within the range
// below (higher rate = more urgent / more attractive to lenders).
export default {
  minInterestRate: 10, // % per annum (lowest the borrower may offer)
  maxInterestRate: 20, // % per annum (highest the borrower may offer)
  annualInterestRate: 10, // default rate when the borrower does not choose one
  minAmount: 10000,
  maxAmount: 5000000,
  minTenureMonths: 6,
  maxTenureMonths: 60,
};