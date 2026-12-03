import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api.js";
import Chatbot from "../components/Chatbot.jsx";

const inr = (n) =>
  n === "Not available" || n == null
    ? "—"
    : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const MATCH_CONFIG = {
  match: { label: "Matches", color: "success", icon: "✅" },
  "no-match": { label: "Does Not Match", color: "danger", icon: "❌" },
  partial: { label: "Partial Match", color: "warning", icon: "◐" },
  unavailable: { label: "Unavailable", color: "neutral", icon: "❓" },
};

const VERDICT_CONFIG = {
  INVEST: { label: "Invest", color: "success", icon: "✅" },
  CAUTIOUS: { label: "Cautious", color: "warning", icon: "⚠️" },
  SKIP: { label: "Skip", color: "danger", icon: "❌" },
};

export default function LenderDashboard() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));

  const [dash, setDash] = useState(null);
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [budget, setBudget] = useState(null);
  const [funding, setFunding] = useState(null);
  const [investAmount, setInvestAmount] = useState("");
  const [investError, setInvestError] = useState("");
  const [investSuccess, setInvestSuccess] = useState("");
  const [investing, setInvesting] = useState(false);
  const [recs, setRecs] = useState(null);
  const [recError, setRecError] = useState("");
  const [recLoading, setRecLoading] = useState(true);
  const [verdict, setVerdict] = useState(null);
  const [verdictError, setVerdictError] = useState("");

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    if (user.role !== "lender") { navigate("/dashboard"); return; }
    API.lenderDashboard().then((d) => setDash(d.dashboard)).catch((e) => setError(e.message));
    API.lenderRecommendations()
      .then((d) => setRecs(d))
      .catch((e) => setRecError(e.message))
      .finally(() => setRecLoading(false));
  }, [user, navigate]);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    API.lenderApplications()
      .then((d) => setApps(d.applications))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { if (user?.role === "lender") load(); }, [user, load]);

  if (!user || user.role !== "lender") return null;

  const openDetails = async (id) => {
    setError(""); setInvestError(""); setInvestSuccess(""); setInvestAmount("");
    setVerdict(null); setVerdictError("");
    try {
      const d = await API.lenderApplicationDetail(id);
      setSelected(d.application);
      const [pf, fn] = await Promise.all([API.lenderPortfolio(), API.lenderFunding(id)]);
      setBudget({ remaining: pf.portfolio.remainingBudget, available: pf.portfolio.availableBudget });
      setFunding(fn.funding);
      API.aiLenderVerdict(id)
        .then((v) => setVerdict(v.advisory))
        .catch((e) => setVerdictError(e.message));
    } catch (e) { setError(e.message); }
  };

  const submitInvest = async () => {
    setInvestError(""); setInvestSuccess("");
    const amt = Number(investAmount);
    if (!amt || amt <= 0) { setInvestError("Enter a positive investment amount."); return; }
    setInvesting(true);
    try {
      const res = await API.lenderInvest({ loanApplicationId: selected.loan.id, amount: amt });
      setInvestSuccess(`Simulated investment of ${inr(amt)} recorded. Funding now ${res.funding.fundingPercent}%.`);
      setInvestAmount("");
      setFunding(res.funding);
      setBudget({ remaining: res.budget.remaining, available: res.budget.available });
      API.lenderDashboard().then((d) => setDash(d.dashboard)).catch(() => {});
      load();
    } catch (e) { setInvestError(e.message); }
    finally { setInvesting(false); }
  };

  return (
    <main className="dash-wrap" role="main">
      <div className="page-header animate-fade">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "var(--sp-6)", flexWrap: "wrap" }}>
          <div>
            <h1 className="page-title">Lender <span>Dashboard</span></h1>
            <p className="page-subtitle">Review approved loans, invest with AI insights, and track your portfolio.</p>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger animate-slide-up" role="alert">{error}</div>}

      {dash && (
        <div className="stats-grid animate-fade" style={{ marginBottom: "var(--sp-8)" }}>
          <div className="stat-card"><div className="stat-icon primary">📋</div><div className="stat-value">{dash.totalApproved}</div><div className="stat-label">Approved Available</div></div>
          <div className="stat-card"><div className="stat-icon success">🎯</div><div className="stat-value">{dash.durationMatch}</div><div className="stat-label">Matching Duration</div></div>
          <div className="stat-card"><div className="stat-icon warning">💰</div><div className="stat-value">{dash.amountMatch}</div><div className="stat-label">Matching Amount</div></div>
          <div className="stat-card"><div className="stat-icon primary">💵</div><div className="stat-value">{inr(dash.availableBudget)}</div><div className="stat-label">Available Budget</div></div>
          <div className="stat-card"><div className="stat-icon success">📊</div><div className="stat-value">{inr(dash.remainingBudget)}</div><div className="stat-label">Remaining Budget</div></div>
          <div className="stat-card"><div className="stat-icon warning">📈</div><div className="stat-value">{inr(dash.totalInvested)}</div><div className="stat-label">Total Invested</div></div>
          <div className="stat-card"><div className="stat-icon purple">🛡️</div><div className="stat-value">{dash.riskLevel || "—"}</div><div className="stat-label">Preferred Risk</div></div>
        </div>
      )}

      {recError && <div className="alert alert-danger animate-slide-up" role="alert">{recError}</div>}

      <section className="panel animate-slide-up" style={{ marginBottom: "var(--sp-8)" }}>
        <h2 className="panel-title" style={{ display: "flex", alignItems: "center", gap: "var(--sp-3)" }}>
          <span style={{ width: 40, height: 40, borderRadius: "var(--r-lg)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--text-lg)" }}>🤖</span>
          AI Recommended Loans
        </h2>
        <p className="form-hint" style={{ marginBottom: "var(--sp-6)" }}>
          Recommendations based on your preferences (budget, amount range, duration, risk, expected return).
          These are suggestions, not guarantees of returns or safety. The match score is not a default probability.
        </p>

        {recs?.overview?.overview && (
          <div className="alert alert-info" style={{ marginBottom: "var(--sp-6)" }}>
            <div className="alert-icon">💡</div>
            <div className="alert-content">
              <strong>AI Overview:</strong> {recs.overview.overview}
            </div>
          </div>
        )}

        {recLoading ? (
          <div className="skeleton" style={{ height: 200 }} />
        ) : !recs || recs.count === 0 ? (
          <div className="card" style={{ padding: "var(--sp-10)", textAlign: "center" }}>
            <div style={{ width: 64, height: 64, borderRadius: "var(--r-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-2xl)", margin: "0 auto var(--sp-4)" }}>🔍</div>
            <h3 style={{ marginBottom: "var(--sp-2)" }}>No Recommendations</h3>
            <p className="text-tertiary">No suitable applications match your current preferences and available budget.</p>
          </div>
        ) : (
          <div style={{ display: "grid", gap: "var(--sp-4)" }}>
            {recs.recommendations.map((r, i) => (
              <div key={r.application_id} className="card card-interactive animate-slide-up" style={{ animationDelay: `${(i + 1) * 40}ms` }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "var(--sp-4)", marginBottom: "var(--sp-4)" }}>
                  <div>
                    <span className="badge badge-primary" style={{ fontSize: "var(--fs-base)", padding: "var(--sp-2) var(--sp-4)" }}>
                      Match {r.match_score}%
                    </span>
                    {r.predicted_risk_category && (
                      <span className={`badge badge-${r.predicted_risk_category === "LOW" ? "success" : r.predicted_risk_category === "MEDIUM" ? "warning" : "danger"}`} style={{ marginLeft: "var(--sp-2)" }}>
                        {r.predicted_risk_category} risk
                        {r.predicted_default_probability != null && ` · ${(r.predicted_default_probability * 100).toFixed(1)}% default`}
                      </span>
                    )}
                  </div>
                  <span className="text-muted text-xs">{r.explanation}</span>
                </div>

                {r.loan && (
                  <div className="grid grid-2 md:grid-2 lg:grid-4" style={{ marginBottom: "var(--sp-4)" }}>
                    <div><div className="text-muted text-xs">Application</div><div className="mono font-medium">{r.loan.id.slice(-8)}</div></div>
                    <div><div className="text-muted text-xs">Borrower</div><div>{r.loan.borrowerName || "—"}</div></div>
                    <div><div className="text-muted text-xs">Requested</div><div className="font-bold">{inr(r.loan.requestedAmount)}</div></div>
                    <div><div className="text-muted text-xs">Purpose</div><div>{r.loan.loanPurpose}</div></div>
                    <div><div className="text-muted text-xs">Rate</div><div><span className="badge badge-primary">{r.loan.interestRate}%</span></div></div>
                    <div><div className="text-muted text-xs">Tenure</div><div>{r.loan.tenureMonths} mo</div></div>
                    <div><div className="text-muted text-xs">Recommended</div><div className="font-bold text-brand">{inr(r.recommended_investment)}</div></div>
                  </div>
                )}

                {r.funding && (
                  <div style={{ marginBottom: "var(--sp-4)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "var(--sp-2)" }}>
                      <span className="text-secondary">Funding Progress</span>
                      <span className="font-semibold">{r.funding.fundingPercent}% · {r.funding.fundingStatus}</span>
                    </div>
                    <div className="progress">
                      <div className="progress-bar" style={{ width: `${r.funding.fundingPercent}%` }}></div>
                    </div>
                    <p className="text-muted text-xs" style={{ marginTop: "var(--sp-2)" }}>
                      {inr(r.funding.fundedAmount)} of {inr(r.funding.requestedAmount)}
                    </p>
                  </div>
                )}

                {r.loan && r.funding?.fundingStatus !== "FULLY_FUNDED" && (
                  <button className="btn btn-primary btn-full" onClick={() => openDetails(r.loan.id)}>
                    <span>💼</span> View & Invest
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel animate-slide-up" style={{ marginBottom: "var(--sp-8)" }}>
        <h2 className="panel-title" style={{ display: "flex", alignItems: "center", gap: "var(--sp-3)" }}>
          <span style={{ width: 40, height: 40, borderRadius: "var(--r-lg)", background: "var(--color-success-subtle)", color: "var(--color-success)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--text-lg)" }}>📋</span>
          All Approved Applications
        </h2>

        {loading ? (
          <div className="skeleton" style={{ height: 300 }} />
        ) : apps.length === 0 ? (
          <div className="card" style={{ padding: "var(--sp-10)", textAlign: "center" }}>
            <div style={{ width: 64, height: 64, borderRadius: "var(--r-full)", background: "var(--color-success-subtle)", color: "var(--color-success)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-2xl)", margin: "0 auto var(--sp-4)" }}>📋</div>
            <h3 style={{ marginBottom: "var(--sp-2)" }}>No Approved Applications</h3>
            <p className="text-tertiary">No approved applications are available for review at this time.</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Application</th>
                  <th>Amount</th>
                  <th>Purpose</th>
                  <th>Rate</th>
                  <th>Duration</th>
                  <th>EMI</th>
                  <th>Total Repayment</th>
                  <th>Date</th>
                  <th>Match</th>
                  <th style={{ width: 60 }}></th>
                </tr>
              </thead>
              <tbody>
                {apps.map((a, i) => {
                  const cfg = MATCH_CONFIG[a.comparisonSummary] || { label: a.comparisonSummary, color: "neutral", icon: "❓" };
                  return (
                    <tr key={a.id} style={{ animationDelay: `${i * 20}ms` }} className="animate-slide-up">
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-3)" }}>
                          <span className="mono" style={{ fontSize: "var(--fs-base)" }}>{a.id.slice(-8)}</span>
                          <span className="text-muted text-xs">{new Date(a.createdAt).toLocaleDateString("en-IN")}</span>
                        </div>
                      </td>
                      <td className="font-semibold">{inr(a.requestedAmount)}</td>
                      <td style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.loanPurpose}</td>
                      <td><span className="badge badge-primary">{a.interestRate}%</span></td>
                      <td>{a.tenureMonths} mo</td>
                      <td>{inr(a.monthlyEMI)}</td>
                      <td>{inr(a.totalRepayment)}</td>
                      <td>{new Date(a.createdAt).toLocaleDateString("en-IN")}</td>
                      <td>
                        <span className={`badge badge-${cfg.color}`}>
                          {cfg.icon} {cfg.label}
                        </span>
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => openDetails(a.id)}>View</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <div className="card animate-scale" style={{ marginTop: "var(--sp-8)" }}>
          <div className="card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--sp-4)" }}>
            <div>
              <h3 className="panel-title" style={{ margin: 0, fontSize: "var(--fs-xl)" }}>
                Application <span className="mono" style={{ fontSize: "var(--fs-base)", color: "var(--text-2)" }}>{selected.loan.id.slice(-8)}</span>
              </h3>
              <span className="badge badge-success">✅ {selected.adminStatus}</span>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>Close</button>
          </div>

          <div className="card-body">
            <div className="tabs" role="tablist">
              <button role="tab" className="tab active" aria-selected="true">Loan Details</button>
              <button role="tab" className="tab" aria-selected="false">Borrower Profile</button>
              <button role="tab" className="tab" aria-selected="false">Repayment</button>
              <button role="tab" className="tab" aria-selected="false">AI Verdict</button>
              <button role="tab" className="tab" aria-selected="false">Invest</button>
            </div>

            <div role="tabpanel" style={{ marginTop: "var(--sp-6)" }}>
              <h4 className="panel-title">Loan Information</h4>
              <div className="grid grid-2 md:grid-3 lg:grid-4" style={{ marginBottom: "var(--sp-6)" }}>
                <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Requested Amount</div>
                  <div className="font-extrabold text-2xl">{inr(selected.loan.requestedAmount)}</div>
                </div>
                <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Interest Rate</div>
                  <div className="font-extrabold text-2xl text-brand">{selected.loan.interestRate}%</div>
                </div>
                <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Tenure</div>
                  <div className="font-extrabold text-2xl">{selected.loan.tenureMonths} months</div>
                </div>
                <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Monthly EMI</div>
                  <div className="font-extrabold text-2xl text-success">{inr(selected.loan.monthlyEMI)}</div>
                </div>
                <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Total Interest</div>
                  <div className="font-bold text-lg">{inr(selected.loan.totalInterest)}</div>
                </div>
                <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Total Repayment</div>
                  <div className="font-bold text-lg">{inr(selected.loan.totalRepayment)}</div>
                </div>
              </div>

              <h4 className="panel-title" style={{ marginTop: "var(--sp-6)" }}>Borrower Financial Analysis</h4>
              <div className="grid grid-2 md:grid-4 lg:grid-6" style={{ marginBottom: "var(--sp-6)" }}>
                <div><div className="text-muted text-xs">Employment</div><div className="font-medium">{selected.borrower.employmentType}{selected.borrower.companyName ? ` · ${selected.borrower.companyName}` : ""}</div></div>
                <div><div className="text-muted text-xs">Work Experience</div><div className="font-medium">{selected.borrower.workExperience} yrs</div></div>
                <div><div className="text-muted text-xs">Monthly Income</div><div className="font-bold">{inr(selected.borrower.monthlyIncome)}</div></div>
                <div><div className="text-muted text-xs">Other Income</div><div className="font-medium">{inr(selected.borrower.otherIncome)}</div></div>
                <div><div className="text-muted text-xs">Total Income</div><div className="font-bold">{inr(selected.borrower.totalMonthlyIncome)}</div></div>
                <div><div className="text-muted text-xs">Monthly Expenses</div><div className="font-medium">{inr(selected.borrower.monthlyExpenses)}</div></div>
                <div><div className="text-muted text-xs">Existing Loans</div><div className="font-medium">{inr(selected.borrower.existingLoans)}</div></div>
                <div><div className="text-muted text-xs">Existing EMI</div><div className="font-medium">{inr(selected.borrower.existingEmi)}</div></div>
                <div><div className="text-muted text-xs">Proposed EMI</div><div className="font-bold text-brand">{inr(selected.borrower.proposedEmi)}</div></div>
                <div><div className="text-muted text-xs">Total EMI</div><div className="font-bold">{inr(selected.borrower.totalEmiObligations)}</div></div>
                <div><div className="text-muted text-xs">DTI Ratio</div><div className="font-bold" style={{ color: selected.borrower.dti <= 35 ? "var(--color-success)" : selected.borrower.dti <= 50 ? "var(--color-warning)" : "var(--color-danger)" }}>{selected.borrower.dti}%</div></div>
                <div><div className="text-muted text-xs">Remaining Money</div><div className="font-bold" style={{ color: selected.borrower.remainingMonthlyMoney >= 0 ? "var(--color-success)" : "var(--color-danger)" }}>{inr(selected.borrower.remainingMonthlyMoney)}</div></div>
              </div>

              {selected.borrower.activeLoans?.length > 0 && (
                <div style={{ marginBottom: "var(--sp-6)" }}>
                  <h4 className="panel-title">Active Loans in System</h4>
                  <div className="table-container">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Loan ID</th>
                          <th>Remaining Balance</th>
                          <th>Monthly EMI</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.borrower.activeLoans.map((al) => (
                          <tr key={al.id}>
                            <td className="mono">{al.id.slice(-8)}</td>
                            <td>{inr(al.outstanding)}</td>
                            <td>{inr(al.emi)}</td>
                            <td><span className="badge badge-success">{al.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
</div>
                </div>
              )}

              <h4 className="panel-title" style={{ marginTop: "var(--sp-6)" }}>Repayment Progress</h4>
              {selected.repayment ? (
                <div className="grid grid-2 md:grid-4 lg:grid-7" style={{ marginBottom: "var(--sp-6)" }}>
                  <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                    <div className="text-muted text-xs">Status</div>
                    <div className="font-bold text-success">{selected.repayment.repaymentStatus}</div>
                  </div>
                  <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                    <div className="text-muted text-xs">Total Payments</div>
                    <div className="font-bold">{selected.repayment.totalInstallments}</div>
                  </div>
                  <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                    <div className="text-muted text-xs">Payments Made</div>
                    <div className="font-bold text-success">{selected.repayment.paidInstallments}</div>
                  </div>
                  <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                    <div className="text-muted text-xs">Payments Left</div>
                    <div className="font-bold">{selected.repayment.paymentsLeft}</div>
                  </div>
                  <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                    <div className="text-muted text-xs">Total Paid</div>
                    <div className="font-bold">{inr(selected.repayment.totalAmountPaid)}</div>
                  </div>
                  <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                    <div className="text-muted text-xs">Remaining Balance</div>
                    <div className="font-bold text-warning">{inr(selected.repayment.remainingAmount)}</div>
                  </div>
                  <div style={{ padding: "var(--sp-4)", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px solid var(--color-border)" }}>
                    <div className="text-muted text-xs">Next EMI</div>
                    <div className="font-medium">{selected.repayment.nextDueDate ? `${inr(selected.repayment.nextEmiAmount)} · ${new Date(selected.repayment.nextDueDate).toLocaleDateString("en-IN")}` : "—"}</div>
                  </div>
                </div>
              ) : (
                <div className="alert alert-info">
                  <div className="alert-icon">ℹ️</div>
                  <div className="alert-content">
                    <div className="alert-title">Repayment Not Started</div>
                    {selected.repaymentHistoryNote}
                  </div>
                </div>
              )}

              <h4 className="panel-title" style={{ marginTop: "var(--sp-6)" }}>AI Investment Verdict</h4>
              {verdictError && <div className="alert alert-danger">{verdictError}</div>}
              {verdict ? (
                <div className="card" style={{ border: "2px solid var(--color-success)", background: "linear-gradient(135deg, var(--color-success-subtle), transparent)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-4)", flexWrap: "wrap", marginBottom: "var(--sp-4)" }}>
                    <span className={`badge badge-${VERDICT_CONFIG[verdict.decision]?.color || "primary"}`} style={{ fontSize: "var(--fs-base)", padding: "var(--sp-2) var(--sp-4)" }}>
                      {VERDICT_CONFIG[verdict.decision]?.icon} {VERDICT_CONFIG[verdict.decision]?.label}
                    </span>
                    {verdict.default_probability != null && (
                      <span className="badge badge-warning">Default Risk: {(verdict.default_probability * 100).toFixed(1)}%</span>
                    )}
                    {verdict.dti_ratio != null && (
                      <span className="badge badge-primary">DTI: {verdict.dti_ratio}%</span>
                    )}
                  </div>
                  <div className="font-semibold text-lg" style={{ marginBottom: "var(--sp-3)" }}>
                    Suggested Investment: <span className="text-success">{inr(verdict.suggested_amount)}</span>
                  </div>
                  <ul style={{ paddingLeft: "var(--sp-6)", color: "var(--text-1)" }}>
                    {verdict.reasons.map((r, i) => <li key={i} style={{ marginBottom: "var(--sp-2)" }}>{r}</li>)}
                  </ul>
                  {verdict.summary && (
                    <p style={{ marginTop: "var(--sp-4)", color: "var(--color-brand)", fontStyle: "italic" }}>
                      <strong>AI:</strong> {verdict.summary}
                    </p>
                  )}
                  <p className="form-hint" style={{ marginTop: "var(--sp-3)" }}>{verdict.disclaimer}</p>
                </div>
              ) : !verdictError && (
                <div className="card" style={{ padding: "var(--sp-8)", textAlign: "center", border: "1px dashed var(--color-border)" }}>
                  <div style={{ width: 48, height: 48, borderRadius: "var(--r-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-xl)", margin: "0 auto var(--sp-4)" }}>🤖</div>
                  <p className="text-secondary">Analyzing with AI models…</p>
                </div>
              )}

              <h4 className="panel-title" style={{ marginTop: "var(--sp-6)" }}>Invest in This Loan</h4>
              {investError && <div className="alert alert-danger">{investError}</div>}
              {investSuccess && <div className="alert alert-success">{investSuccess}</div>}
              {funding?.fundingStatus === "FULLY_FUNDED" ? (
                <div className="alert alert-info">
                  <div className="alert-icon">ℹ️</div>
                  <div className="alert-content">
                    <div className="alert-title">Fully Funded</div>
                    This application is fully funded and no longer accepts investments.
                  </div>
                </div>
              ) : (
                <div>
                  <div className="form-row" style={{ gap: "var(--sp-6)", alignItems: "flex-end" }}>
                    <div className="form-group" style={{ margin: 0, flex: 1 }}>
                      <label className="form-label" htmlFor="investAmount">Amount to Invest (₹) *</label>
                      <input id="investAmount" className="form-input" type="number" value={investAmount} onChange={(e) => setInvestAmount(e.target.value)} placeholder="Enter amount" />
                      <div className="form-hint">Available budget: {inr(budget?.remaining)}</div>
                    </div>
                    <button className="btn btn-primary btn-lg" disabled={investing} onClick={submitInvest} style={{ height: "fit-content" }}>
                      {investing ? <> <span className="btn-loading" /> Investing…</> : <><span>💼</span> Confirm Investment</>}
                    </button>
                  </div>
                  <p className="form-hint" style={{ marginTop: "var(--sp-3)" }}>This is a simulated investment only; no real funds are transferred.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <Chatbot role={user.role} />
    </main>
  );
}