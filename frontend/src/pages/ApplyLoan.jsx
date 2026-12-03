import { useState, useEffect, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import API from "../api.js";

const inr = (n) =>
  "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const getDtiStatus = (dti) => {
  if (dti <= 35) return { label: "Healthy", color: "success", icon: "✅" };
  if (dti <= 50) return { label: "Moderate", color: "warning", icon: "⚠️" };
  return { label: "High Risk", color: "danger", icon: "🔴" };
};

const getDtiProgressColor = (dti) => {
  if (dti <= 35) return "var(--color-success)";
  if (dti <= 50) return "var(--color-warning)";
  return "var(--color-danger)";
};

export default function ApplyLoan() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));

  const [form, setForm] = useState({
    requestedAmount: "",
    loanPurpose: "",
    tenureMonths: "12",
    interestRate: "",
  });
  const [policy, setPolicy] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileMissing, setProfileMissing] = useState(false);
  const [approvedLoans, setApprovedLoans] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [advice, setAdvice] = useState(null);
  const [adviceLoading, setAdviceLoading] = useState(false);
  const [adviceError, setAdviceError] = useState("");

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    if (user.role !== "borrower") { navigate("/dashboard"); return; }
    API.getLoanConfig()
      .then((d) => setPolicy(d.policy))
      .catch(() => {});
    API.getFinancial(user.id)
      .then((d) => { if (d.financial) setProfile(d.financial); else setProfileMissing(true); })
      .catch(() => setProfileMissing(true));
    API.myLoans()
      .then((d) => setApprovedLoans((d.applications || []).filter((l) => l.status === "APPROVED")))
      .catch(() => {});
  }, [user, navigate]);

  const minRate = policy?.minInterestRate ?? 10;
  const maxRate = policy?.maxInterestRate ?? 20;
  const rate = form.interestRate !== "" && Number(form.interestRate) > 0
    ? Number(form.interestRate)
    : policy?.annualInterestRate ?? minRate;

  const calc = useMemo(() => {
    const P = Number(form.requestedAmount);
    const N = Number(form.tenureMonths);
    const R = rate / 12 / 100;
    if (!(P > 0) || !(N > 0) || R < 0 || Number.isNaN(R)) return null;
    if (R === 0) return { emi: P / N, totalInterest: 0, totalRepayment: P };
    const factor = Math.pow(1 + R, N);
    const emi = (P * R * factor) / (factor - 1);
    const totalRepayment = emi * N;
    return { emi, totalInterest: totalRepayment - P, totalRepayment };
  }, [form.requestedAmount, form.tenureMonths, rate]);

  const approvedEmi = approvedLoans.reduce((s, l) => s + (l.monthlyEMI || 0), 0);
  const combinedExistingEmi = (profile?.existingEmi || 0) + approvedEmi;
  const combinedExistingLoans = (profile?.existingLoans || 0) + approvedLoans.length;

  const affordability = useMemo(() => {
    const monthlyIncome = profile?.monthlyIncome || 0;
    const otherIncome = profile?.otherIncome || 0;
    const totalMonthlyIncome = monthlyIncome + otherIncome;
    const existingEmi = (profile?.existingEmi || 0) + approvedEmi;
    const monthlyExpenses = profile?.monthlyExpenses || 0;
    const proposedEmi = calc?.emi || 0;
    const totalDebt = existingEmi + proposedEmi;
    const remaining = totalMonthlyIncome - monthlyExpenses - existingEmi - proposedEmi;
    const dti = totalMonthlyIncome > 0 ? (totalDebt / totalMonthlyIncome) * 100 : 0;
    return { totalMonthlyIncome, existingEmi, proposedEmi, totalDebt, monthlyExpenses, remaining, dti };
  }, [profile, calc, approvedEmi]);

  const amountNum = Number(form.requestedAmount);
  const tenureNum = Number(form.tenureMonths);
  const dtiStatus = getDtiStatus(affordability.dti);
  const dtiProgressColor = getDtiProgressColor(affordability.dti);

  useEffect(() => {
    if (!profile || !(amountNum > 0) || !(tenureNum > 0)) { setAdvice(null); return; }
    let alive = true;
    setAdviceLoading(true);
    setAdviceError("");
    const t = setTimeout(() => {
      API.aiBorrowerAdvice({ requestedAmount: amountNum, tenureMonths: tenureNum, interestRate: rate })
        .then((d) => { if (alive) setAdvice(d.advisory); })
        .catch((e) => { if (alive) setAdviceError(e.message); })
        .finally(() => { if (alive) setAdviceLoading(false); });
    }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [profile, amountNum, tenureNum, rate]);

  if (!user || user.role !== "borrower") return null;

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(""); setSuccess("");
    if (profileMissing) { setError("Please complete your financial profile first."); return; }
    if (!calc) { setError("Enter a valid amount and tenure."); return; }
    setSubmitting(true);
    try {
      const data = await API.applyLoan({
        requestedAmount: Number(form.requestedAmount),
        loanPurpose: form.loanPurpose,
        tenureMonths: Number(form.tenureMonths),
        interestRate: rate,
      });
      setSuccess(`Application submitted successfully. Status: ${data.application.status}.`);
      setForm({ requestedAmount: "", loanPurpose: "", tenureMonths: "12", interestRate: "" });
    } catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  };

  return (
    <main className="apply-loan-page">
      <div className="container">
        <header className="page-header animate-fade">
          <div className="page-header-content">
            <div>
              <h1 className="page-title">Apply for <span>Loan</span></h1>
              <p className="page-subtitle">Request a loan and review your EMI before submitting. Choose your rate based on urgency.</p>
            </div>
            <Link to="/dashboard" className="btn btn-ghost">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              Back to Dashboard
            </Link>
          </div>
        </header>

        {error && <div className="alert alert-danger animate-slide-up" role="alert">{error}</div>}
        {success && <div className="alert alert-success animate-slide-up" role="alert">{success}</div>}

        {profileMissing && (
          <div className="alert alert-warning animate-slide-up" role="alert" style={{ marginBottom: "var(--sp-6)" }}>
            <div className="alert-icon">⚠️</div>
            <div className="alert-content">
              <div className="alert-title">Complete Your Financial Profile</div>
              You must complete your financial profile before applying. <Link to="/financial" style={{ color: "var(--color-warning-strong)", fontWeight: "var(--fw-semibold)" }}>Complete profile</Link>.
            </div>
          </div>
        )}

        <form onSubmit={onSubmit} className="apply-form">
          {/* Loan Details */}
          <section className="form-section card animate-slide-up">
            <header className="section-header">
              <div className="section-icon brand">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                  <polyline points="10 9 9 9 8 9" />
                </svg>
              </div>
              <div>
                <h2 className="section-title">Loan Details</h2>
                <p className="section-description">Enter the loan amount, duration, and purpose.</p>
              </div>
            </header>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label" htmlFor="requestedAmount">Requested Amount (₹) <span className="required" aria-hidden="true">*</span></label>
                <input
                  id="requestedAmount"
                  name="requestedAmount"
                  type="number"
                  className="form-input"
                  value={form.requestedAmount}
                  onChange={onChange}
                  required
                  min={policy?.minAmount || 10000}
                  max={policy?.maxAmount || 5000000}
                  placeholder="e.g., 250000"
                  aria-describedby="amount-hint"
                />
                <div id="amount-hint" className="form-hint">Range: {inr(policy?.minAmount)} – {inr(policy?.maxAmount)}</div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="tenureMonths">Duration (months) <span className="required" aria-hidden="true">*</span></label>
                <input
                  id="tenureMonths"
                  name="tenureMonths"
                  type="number"
                  className="form-input"
                  value={form.tenureMonths}
                  onChange={onChange}
                  required
                  min={policy?.minTenureMonths || 6}
                  max={policy?.maxTenureMonths || 60}
                  placeholder="12"
                  aria-describedby="tenure-hint"
                />
                <div id="tenure-hint" className="form-hint">Range: {policy?.minTenureMonths} – {policy?.maxTenureMonths} months</div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="loanPurpose">Purpose of Loan <span className="required" aria-hidden="true">*</span></label>
              <input
                id="loanPurpose"
                name="loanPurpose"
                type="text"
                className="form-input"
                value={form.loanPurpose}
                onChange={onChange}
                required
                placeholder="e.g., Home renovation, Business expansion, Education"
              />
            </div>

            {/* Interest Rate Slider */}
            <div className="form-group">
              <label className="form-label" htmlFor="interestRate">
                Interest Rate (%) — Choose by Urgency
                <span className="badge badge-primary" style={{ marginLeft: "var(--sp-2)", fontSize: "var(--fs-xs)" }}>{rate}%</span>
              </label>
              <div className="rate-slider-wrapper">
                <input
                  id="interestRate"
                  name="interestRate"
                  type="range"
                  min={minRate}
                  max={maxRate}
                  step="1"
                  value={rate}
                  onChange={onChange}
                  className="rate-slider"
                  aria-valuemin={minRate}
                  aria-valuemax={maxRate}
                  aria-valuenow={rate}
                  aria-label="Interest rate percentage"
                />
                <div className="rate-labels">
                  <span>{minRate}% <span className="rate-label-desc">Low urgency</span></span>
                  <span>{maxRate}% <span className="rate-label-desc">High urgency</span></span>
                </div>
              </div>
              <p className="form-hint">A higher rate makes your loan more attractive to lenders and may get funded faster.</p>
            </div>
          </section>

          {/* Financial Profile */}
          <section className="form-section card animate-slide-up" style={{ animationDelay: "50ms" }}>
            <header className="section-header">
              <div className="section-icon success">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 13v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                  <polyline points="17 1 23 7 17 13" />
                  <path d="M12 18h.01" />
                  <path d="M16 12h.01" />
                  <path d="M8 12h.01" />
                  <path d="M12 6h.01" />
                </svg>
              </div>
              <div>
                <h2 className="section-title">Financial Profile</h2>
                <p className="section-description">Your current financial snapshot from your profile.</p>
              </div>
            </header>

            <div className="metric-grid">
              <div className="metric-card">
                <div className="metric-label">Employment</div>
                <div className="metric-value">{profile?.employmentType || "—"}{profile?.companyName ? ` · ${profile.companyName}` : ""}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Work Experience</div>
                <div className="metric-value">{profile?.workExperience != null ? `${profile.workExperience} yrs` : "—"}</div>
              </div>
              <div className="metric-card highlight">
                <div className="metric-label">Monthly Income</div>
                <div className="metric-value primary">{inr(profile?.monthlyIncome)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Other Income</div>
                <div className="metric-value">{inr(profile?.otherIncome)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Monthly Expenses</div>
                <div className="metric-value">{inr(profile?.monthlyExpenses)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Existing Loans</div>
                <div className="metric-value">{combinedExistingLoans}</div>
              </div>
              <div className="metric-card highlight">
                <div className="metric-label">Existing EMI</div>
                <div className="metric-value warning">{inr(combinedExistingEmi)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">KYC Status</div>
                <div className="metric-value">
                  <span className="badge badge-success" style={{ fontSize: "var(--fs-xs)" }}>
                    {profile?.kycStatus || "—"}
                  </span>
                </div>
              </div>
            </div>

            {approvedLoans.length > 0 && (
              <div className="info-notice" style={{ marginTop: "var(--sp-4)" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4" />
                  <path d="M12 8h.01" />
                </svg>
                <span>Includes {approvedLoans.length} approved loan(s) with combined EMI {inr(approvedEmi)}.</span>
              </div>
            )}
          </section>

          {/* EMI Calculation */}
          <section className="form-section card emi-section animate-slide-up" style={{ animationDelay: "100ms" }}>
            <header className="section-header">
              <div className="section-icon brand">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 6v6l4 2" />
                </svg>
              </div>
              <div>
                <h2 className="section-title">EMI Calculation</h2>
                <p className="section-description">Real-time calculation based on your inputs above.</p>
              </div>
            </header>

            {calc ? (
              <div className="emi-grid">
                <div className="emi-card">
                  <div className="emi-label">Loan Amount</div>
                  <div className="emi-value">{inr(form.requestedAmount)}</div>
                </div>
                <div className="emi-card">
                  <div className="emi-label">Interest Rate</div>
                  <div className="emi-value brand">{rate}%</div>
                </div>
                <div className="emi-card">
                  <div className="emi-label">Duration</div>
                  <div className="emi-value">{form.tenureMonths} months</div>
                </div>
                <div className="emi-card emi-primary">
                  <div className="emi-label">Monthly EMI</div>
                  <div className="emi-value success">{inr(calc.emi)}</div>
                </div>
                <div className="emi-card">
                  <div className="emi-label">Total Interest</div>
                  <div className="emi-value">{inr(calc.totalInterest)}</div>
                </div>
                <div className="emi-card">
                  <div className="emi-label">Total Repayment</div>
                  <div className="emi-value">{inr(calc.totalRepayment)}</div>
                </div>
              </div>
            ) : (
              <div className="emi-placeholder">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 6v6l4 2" />
                </svg>
                <p>Enter amount and duration to see your EMI.</p>
              </div>
            )}
          </section>

          {/* Affordability */}
          <section className="form-section card animate-slide-up" style={{ animationDelay: "150ms" }}>
            <header className="section-header">
              <div className="section-icon warning">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              </div>
              <div>
                <h2 className="section-title">Financial Affordability</h2>
                <p className="section-description">Debt-to-Income ratio and cash flow analysis.</p>
              </div>
            </header>

            <div className="affordability-grid">
              <div className="affordability-card">
                <div className="affordability-label">Total Monthly Income</div>
                <div className="affordability-value">{inr(affordability.totalMonthlyIncome)}</div>
              </div>
              <div className="affordability-card">
                <div className="affordability-label">Existing EMI</div>
                <div className="affordability-value">{inr(affordability.existingEmi)}</div>
              </div>
              <div className="affordability-card highlight">
                <div className="affordability-label">Proposed EMI</div>
                <div className="affordability-value brand">{inr(affordability.proposedEmi)}</div>
              </div>
              <div className="affordability-card">
                <div className="affordability-label">Total Debt</div>
                <div className="affordability-value">{inr(affordability.totalDebt)}</div>
              </div>
              <div className="affordability-card">
                <div className="affordability-label">Monthly Expenses</div>
                <div className="affordability-value">{inr(affordability.monthlyExpenses)}</div>
              </div>
              <div className="affordability-card" style={{ color: affordability.remaining >= 0 ? "var(--color-success)" : "var(--color-danger)" }}>
                <div className="affordability-label">Remaining Money</div>
                <div className="affordability-value">{inr(affordability.remaining)}</div>
              </div>
            </div>

            {/* DTI Progress Indicator */}
            <div className="dti-section" style={{ marginTop: "var(--sp-6)" }}>
              <div className="dti-header">
                <div>
                  <div className="dti-label">Debt-to-Income Ratio</div>
                  <div className="dti-value" style={{ color: dtiProgressColor }}>{affordability.dti.toFixed(1)}%</div>
                </div>
                <div className="dti-status">
                  <span className={`badge badge-${dtiStatus.color}`}>
                    <span className="badge-dot" style={{ background: dtiProgressColor, boxShadow: `0 0 8px ${dtiProgressColor}` }} aria-hidden="true"></span>
                    {dtiStatus.label} {dtiStatus.icon}
                  </span>
                </div>
              </div>
              <div className="dti-progress" role="progressbar" aria-valuenow={Math.min(affordability.dti, 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Debt to Income ratio">
                <div className="dti-progress-bar" style={{ width: `${Math.min(affordability.dti, 100)}%`, background: dtiProgressColor }}></div>
              </div>
              <div className="dti-markers">
                <span>0%</span>
                <span>35%</span>
                <span>50%</span>
                <span>100%</span>
              </div>
              <p className="form-hint" style={{ marginTop: "var(--sp-3)" }}>
                <strong>Note:</strong> DTI ≤ 35% is considered healthy. This summary is an estimate only and does not guarantee loan approval.
              </p>
            </div>
          </section>

          {/* AI Advice */}
          {adviceError && <div className="alert alert-danger animate-slide-up" role="alert">{adviceError}</div>}
          {advice && (
            <section className="form-section card ai-section animate-slide-up" style={{ animationDelay: "200ms" }}>
              <header className="section-header">
                <div className="section-icon success">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="3" width="20" height="14" rx="2" />
                    <path d="M22 17H2" />
                    <path d="M15 22v-4" />
                    <path d="M9 22v-4" />
                  </svg>
                </div>
                <div>
                  <h2 className="section-title">AI Loan Options</h2>
                  <p className="section-description">AI-powered recommendations based on your financial profile.</p>
                </div>
              </header>

              <div className="ai-options-grid">
                {/* Chosen */}
                <article className="ai-option-card chosen">
                  <div className="ai-option-badge primary">Your Selection</div>
                  <div className="ai-option-amount">{inr(advice.chosen.requested_amount)}</div>
                  <div className="ai-option-details">{advice.chosen.tenure_months} months · EMI {inr(advice.chosen.monthly_emi)}</div>
                  <div className="ai-option-probability">
                    <span className="badge badge-success">
                      Acceptance ~{advice.chosen.acceptance_probability}% ({advice.chosen.acceptance_label})
                    </span>
                  </div>
                  <div className="ai-option-dti">
                    DTI {advice.chosen.dti_ratio}% · {advice.chosen.affordable ? "✅ Affordable" : "⚠️ High risk"}
                  </div>
                </article>

                {/* Recommended */}
                <article className="ai-option-card recommended">
                  <div className="ai-option-badge success">AI Recommended</div>
                  <div className="ai-option-amount success">{inr(advice.recommended.requested_amount)}</div>
                  <div className="ai-option-details">{advice.recommended.tenure_months} months · EMI {inr(advice.recommended.monthly_emi)}</div>
                  <div className="ai-option-probability">
                    <span className="badge badge-success">
                      Acceptance ~{advice.recommended.acceptance_probability}% ({advice.recommended.acceptance_label})
                    </span>
                  </div>
                  <div className="ai-option-dti">
                    DTI {advice.recommended.dti_ratio}% · {advice.recommended.affordable ? "✅ Affordable" : "⚠️ High risk"}
                  </div>
                  {advice.recommended.requested_amount !== advice.chosen.requested_amount && (
                    <button
                      type="button"
                      className="btn btn-primary btn-full"
                      style={{ marginTop: "var(--sp-4)" }}
                      onClick={() => setForm({ ...form, requestedAmount: String(advice.recommended.requested_amount), tenureMonths: String(advice.recommended.tenure_months) })}
                    >
                      Use This Option
                    </button>
                  )}
                </article>
              </div>

              <div className="ai-rationale">
                <p>{advice.rationale}</p>
                {advice.summary && (
                  <p className="ai-summary">
                    <strong>AI:</strong> {advice.summary}
                  </p>
                )}
                <p className="form-hint" style={{ margin: 0 }}>{advice.disclaimer}</p>
              </div>
            </section>
          )}

          {/* Submit */}
          <div className="form-actions animate-slide-up" style={{ animationDelay: "250ms" }}>
            <button type="submit" className="btn btn-primary btn-lg btn-submit" disabled={submitting || profileMissing} aria-busy={submitting}>
              {submitting ? (
                <>
                  <svg className="btn-spinner" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                    <path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round" />
                  </svg>
                  Submitting…
                </>
              ) : (
                <>
                  <span aria-hidden="true">✨</span> Submit Application
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}