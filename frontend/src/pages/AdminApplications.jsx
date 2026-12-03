import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api.js";
import Chatbot from "../components/Chatbot.jsx";

const inr = (n) =>
  n == null ? "—" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const STATUS_CONFIG = {
  PENDING: { label: "Pending", color: "warning", icon: "⏳" },
  APPROVED: { label: "Approved", color: "success", icon: "✅" },
  REJECTED: { label: "Rejected", color: "danger", icon: "❌" },
  ADDITIONAL_INFO_REQUIRED: { label: "Needs Info", color: "primary", icon: "ℹ️" },
};

const DECISIONS = [
  { value: "APPROVED", label: "Approve", icon: "✅", color: "success" },
  { value: "REJECTED", label: "Reject", icon: "❌", color: "danger" },
  { value: "ADDITIONAL_INFO_REQUIRED", label: "Request Additional Info", icon: "ℹ️", color: "primary" },
];

export default function AdminApplications() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));

  const [stats, setStats] = useState(null);
  const [apps, setApps] = useState([]);
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState("APPROVED");
  const [reason, setReason] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [verdict, setVerdict] = useState(null);
  const [verdictError, setVerdictError] = useState("");

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    if (user.role !== "admin") { navigate("/dashboard"); return; }
    API.adminStats().then((d) => setStats(d.stats)).catch((e) => setError(e.message));
  }, [user, navigate]);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    const params = {};
    if (status !== "ALL") params.status = status;
    if (search) params.search = search;
    API.adminApplications(params)
      .then((d) => setApps(d.applications))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [status, search]);

  useEffect(() => { if (user?.role === "admin") load(); }, [user, load]);

  if (!user || user.role !== "admin") return null;

  const openDetails = async (id) => {
    setNotice(""); setReason(""); setDecision("APPROVED"); setConfirming(false);
    setVerdict(null); setVerdictError("");
    try {
      const d = await API.adminApplicationDetail(id);
      setSelected(d.application);
      API.aiAdminVerdict(id)
        .then((v) => setVerdict(v.advisory))
        .catch((e) => setVerdictError(e.message));
    } catch (e) { setError(e.message); }
  };

  const submitDecision = async () => {
    if (!reason.trim()) { setError("A reason is required for any decision."); return; }
    setSubmitting(true); setError("");
    try {
      const d = await API.adminDecision(selected.loan.id, { newStatus: decision, reason });
      setSelected({ ...selected, loan: d.application, history: d.application.history });
      setNotice(`Decision saved: ${decision}.`);
      setReason(""); setConfirming(false);
      API.adminStats().then((s) => setStats(s.stats)).catch(() => {});
      load();
    } catch (e) { setError(e.message); }
    finally { setSubmitting(false); }
  };

  const finalized = ["APPROVED", "REJECTED"].includes(selected?.loan?.status);

  return (
    <main className="dash-wrap" role="main">
      <div className="page-header animate-fade">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "var(--space-6)", flexWrap: "wrap" }}>
          <div>
            <h1 className="page-title">Admin <span>Review</span></h1>
            <p className="page-subtitle">Review loan applications and record decisions with AI-powered insights.</p>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger animate-slide-up" role="alert">{error}</div>}
      {notice && <div className="alert alert-success animate-slide-up" role="alert">{notice}</div>}

      {stats && (
        <div className="stats-grid animate-fade" style={{ marginBottom: "var(--space-8)" }}>
          <div className="stat-card"><div className="stat-icon primary">📋</div><div className="stat-value">{stats.total}</div><div className="stat-label">Total Applications</div></div>
          <div className="stat-card"><div className="stat-icon warning">⏳</div><div className="stat-value">{stats.pending}</div><div className="stat-label">Pending Review</div></div>
          <div className="stat-card"><div className="stat-icon success">✅</div><div className="stat-value">{stats.approved}</div><div className="stat-label">Approved</div></div>
          <div className="stat-card"><div className="stat-icon danger">❌</div><div className="stat-value">{stats.rejected}</div><div className="stat-label">Rejected</div></div>
          <div className="stat-card"><div className="stat-icon primary">ℹ️</div><div className="stat-value">{stats.additional}</div><div className="stat-label">Needs Info</div></div>
        </div>
      )}

      <div className="panel animate-slide-up" style={{ marginBottom: "var(--space-6)" }}>
        <div className="form-row" style={{ margin: 0, alignItems: "flex-end" }}>
          <div className="form-group" style={{ margin: 0, flex: 1 }}>
            <label className="form-label" htmlFor="status">Filter by Status</label>
            <select id="status" className="form-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="ADDITIONAL_INFO_REQUIRED">Needs Info</option>
            </select>
          </div>
          <div className="form-group" style={{ margin: 0, flex: 1 }}>
            <label className="form-label" htmlFor="search">Search (ID or Borrower Name)</label>
            <input id="search" className="form-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search applications…" />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="panel skeleton" style={{ height: 300 }} />
      ) : apps.length === 0 ? (
        <div className="card animate-slide-up" style={{ padding: "var(--space-12)", textAlign: "center" }}>
          <div style={{ width: 80, height: 80, borderRadius: "var(--radius-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--text-3xl)", margin: "0 auto var(--space-6)" }}>📋</div>
          <h2 style={{ fontSize: "var(--text-2xl)", marginBottom: "var(--space-3)" }}>No Applications Found</h2>
          <p className="text-tertiary">No applications match your current filters.</p>
        </div>
      ) : (
        <div className="table-container animate-slide-up">
          <table className="table">
            <thead>
              <tr>
                <th>Application</th>
                <th>Borrower</th>
                <th>Amount</th>
                <th>Purpose</th>
                <th>Rate</th>
                <th>EMI</th>
                <th>Date</th>
                <th>Status</th>
                <th style={{ width: 60 }}></th>
              </tr>
            </thead>
            <tbody>
              {apps.map((a) => {
                const cfg = STATUS_CONFIG[a.status] || { label: a.status, color: "neutral", icon: "❓" };
                return (
                  <tr key={a.id} style={{ cursor: "pointer" }} onClick={() => openDetails(a.id)}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                        <span className="mono" style={{ fontSize: "var(--text-base)" }}>{a.id.slice(-8)}</span>
                        <span className="text-muted text-xs">{new Date(a.createdAt).toLocaleDateString("en-IN")}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                        <div className="avatar avatar-sm" style={{ background: "linear-gradient(135deg, var(--color-brand), var(--color-brand-hover))" }}>{a.borrowerName?.[0]?.toUpperCase() || "U"}</div>
                        <div>
                          <div className="font-medium">{a.borrowerName}</div>
                          <div className="text-muted text-xs">{a.borrowerEmail}</div>
                        </div>
                      </div>
                    </td>
                    <td className="font-semibold">{inr(a.requestedAmount)}</td>
                    <td style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.loanPurpose}</td>
                    <td><span className="badge badge-primary">{a.interestRate}%</span></td>
                    <td>{inr(a.monthlyEMI)}</td>
                    <td>{new Date(a.createdAt).toLocaleDateString("en-IN")}</td>
                    <td>
                      <span className={`badge badge-${cfg.color}`}>
                        {cfg.icon} {cfg.label}
                      </span>
                    </td>
                    <td style={{ textAlign: "center", color: "var(--color-text-muted)" }}>→</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="card animate-scale" style={{ marginTop: "var(--space-8)" }}>
          <div className="card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--space-4)" }}>
            <div>
              <h3 className="panel-title" style={{ margin: 0, fontSize: "var(--text-xl)" }}>
                Application <span className="mono" style={{ fontSize: "var(--text-base)", color: "var(--color-text-tertiary)" }}>{selected.loan.id.slice(-8)}</span>
              </h3>
              <p className="text-tertiary text-sm" style={{ marginTop: "var(--space-1)" }}>Created {new Date(selected.loan.createdAt).toLocaleString("en-IN")}</p>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>Close</button>
          </div>

          <div className="card-body">
            <div className="tabs" role="tablist">
              <button role="tab" className="tab active" aria-selected="true">Loan Details</button>
              <button role="tab" className="tab" aria-selected="false">Borrower Profile</button>
              <button role="tab" className="tab" aria-selected="false">Financial Analysis</button>
              <button role="tab" className="tab" aria-selected="false">AI Verdict</button>
              <button role="tab" className="tab" aria-selected="false">History</button>
            </div>

            <div role="tabpanel" style={{ marginTop: "var(--space-6)" }}>
              <h4 className="panel-title">Loan Information</h4>
              <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)", marginBottom: "var(--space-6)" }}>
                <div style={{ padding: "var(--space-4)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Requested Amount</div>
                  <div className="font-extrabold text-2xl">{inr(selected.loan.requestedAmount)}</div>
                </div>
                <div style={{ padding: "var(--space-4)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Interest Rate</div>
                  <div className="font-extrabold text-2xl" style={{ color: "var(--color-brand)" }}>{selected.loan.interestRate}%</div>
                </div>
                <div style={{ padding: "var(--space-4)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Tenure</div>
                  <div className="font-extrabold text-2xl">{selected.loan.tenureMonths} months</div>
                </div>
                <div style={{ padding: "var(--space-4)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Monthly EMI</div>
                  <div className="font-extrabold text-2xl" style={{ color: "var(--color-success)" }}>{inr(selected.loan.monthlyEMI)}</div>
                </div>
                <div style={{ padding: "var(--space-4)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Total Interest</div>
                  <div className="font-bold text-lg">{inr(selected.loan.totalInterest)}</div>
                </div>
                <div style={{ padding: "var(--space-4)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)" }}>
                  <div className="text-muted text-xs">Total Repayment</div>
                  <div className="font-bold text-lg">{inr(selected.loan.totalRepayment)}</div>
                </div>
              </div>

              <h4 className="panel-title" style={{ marginTop: "var(--space-6)" }}>Borrower Information</h4>
              {selected.borrower.hasFinancialProfile ? (
                <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-4)" }}>
                  <div><div className="text-muted text-xs">Name</div><div className="font-medium">{selected.borrower.name}</div></div>
                  <div><div className="text-muted text-xs">Email</div><div className="font-medium">{selected.borrower.email}</div></div>
                  <div><div className="text-muted text-xs">Employment</div><div className="font-medium">{selected.borrower.employmentType || "—"}{selected.borrower.companyName ? ` · ${selected.borrower.companyName}` : ""}</div></div>
                  <div><div className="text-muted text-xs">Work Exp.</div><div className="font-medium">{selected.borrower.workExperience != null ? `${selected.borrower.workExperience} yrs` : "—"}</div></div>
                  <div><div className="text-muted text-xs">Monthly Income</div><div className="font-bold">{inr(selected.borrower.monthlyIncome)}</div></div>
                  <div><div className="text-muted text-xs">Other Income</div><div className="font-medium">{inr(selected.borrower.otherIncome)}</div></div>
                  <div><div className="text-muted text-xs">Monthly Expenses</div><div className="font-medium">{inr(selected.borrower.monthlyExpenses)}</div></div>
                  <div><div className="text-muted text-xs">Existing Loans</div><div className="font-medium">{inr(selected.borrower.existingLoans)}</div></div>
                  <div><div className="text-muted text-xs">Existing EMI</div><div className="font-medium">{inr(selected.borrower.existingEmi)}</div></div>
                </div>
              ) : (
                <div className="alert alert-warning">
                  <div className="alert-icon">⚠️</div>
                  <div className="alert-content">
                    <div className="alert-title">No Financial Profile</div>
                    The borrower has not completed their financial profile.
                  </div>
                </div>
              )}

              <h4 className="panel-title" style={{ marginTop: "var(--space-6)" }}>Financial Analysis</h4>
              <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-4)" }}>
                <div style={{ padding: "var(--space-5)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)", textAlign: "center" }}>
                  <div className="text-muted text-xs">Total Monthly Income</div>
                  <div className="font-extrabold text-2xl">{inr(selected.analysis.totalMonthlyIncome)}</div>
                </div>
                <div style={{ padding: "var(--space-5)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)", textAlign: "center" }}>
                  <div className="text-muted text-xs">Total Debt Obligations</div>
                  <div className="font-extrabold text-2xl">{inr(selected.analysis.totalMonthlyDebtObligations)}</div>
                </div>
                <div style={{ padding: "var(--space-5)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)", textAlign: "center" }}>
                  <div className="text-muted text-xs">Debt-to-Income Ratio</div>
                  <div className="font-extrabold text-2xl" style={{ color: selected.analysis.dti <= 35 ? "var(--color-success)" : selected.analysis.dti <= 50 ? "var(--color-warning)" : "var(--color-danger)" }}>{selected.analysis.dti}%</div>
                </div>
                <div style={{ padding: "var(--space-5)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)", textAlign: "center" }}>
                  <div className="text-muted text-xs">Remaining Monthly Money</div>
                  <div className="font-extrabold text-2xl" style={{ color: selected.analysis.remainingMonthlyMoney >= 0 ? "var(--color-success)" : "var(--color-danger)" }}>{inr(selected.analysis.remainingMonthlyMoney)}</div>
                </div>
              </div>

              <h4 className="panel-title" style={{ marginTop: "var(--space-6)" }}>AI Recommendation</h4>
              {verdictError && <div className="alert alert-danger">{verdictError}</div>}
              {verdict ? (
                <div className="card" style={{ border: "2px solid var(--color-success)", background: "linear-gradient(135deg, var(--color-success-subtle), transparent)", padding: "var(--space-6)" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-4)", flexWrap: "wrap" }}>
                    <span className={`badge badge-${verdict.recommendation === "APPROVE" ? "success" : verdict.recommendation === "REJECT" ? "danger" : "primary"}`} style={{ fontSize: "var(--text-base)", padding: "var(--space-2) var(--space-4)" }}>
                      {verdict.recommendation === "APPROVE" && "✅"} {verdict.recommendation === "REJECT" && "❌"} {verdict.recommendation === "ADDITIONAL_INFO" && "ℹ️"} {verdict.recommendation}
                    </span>
                    {verdict.default_probability != null && (
                      <span className="badge badge-warning" style={{ fontSize: "var(--text-sm)" }}>
                        Default Risk: {(verdict.default_probability * 100).toFixed(1)}%
                      </span>
                    )}
                    {verdict.dti_ratio != null && (
                      <span className="badge badge-primary" style={{ fontSize: "var(--text-sm)" }}>
                        DTI: {verdict.dti_ratio}%
                      </span>
                    )}
                  </div>
                  <ul style={{ marginTop: "var(--space-4)", paddingLeft: "var(--space-6)", color: "var(--color-text-secondary)" }}>
                    {verdict.reasons.map((r, i) => <li key={i} style={{ marginBottom: "var(--space-2)" }}>{r}</li>)}
                  </ul>
                  {verdict.risk_factors?.length > 0 && (
                    <p style={{ marginTop: "var(--space-4)", fontSize: "var(--text-sm)", color: "var(--color-warning)" }}>
                      <strong>Risk Factors:</strong> {verdict.risk_factors.join(", ")}
                    </p>
                  )}
                  {verdict.summary && (
                    <p style={{ marginTop: "var(--space-4)", color: "var(--color-brand)", fontStyle: "italic" }}>
                      <strong>AI:</strong> {verdict.summary}
                    </p>
                  )}
                  <button
                    className="btn btn-secondary"
                    style={{ marginTop: "var(--space-4)" }}
                    onClick={() => {
                      setReason(verdict.reasons.join(" "));
                      setDecision(verdict.recommendation === "ADDITIONAL_INFO" ? "ADDITIONAL_INFO_REQUIRED" : verdict.recommendation === "REJECT" ? "REJECTED" : "APPROVED");
                    }}
                  >
                    Use AI Reason
                  </button>
                  <p className="form-hint" style={{ marginTop: "var(--space-2)" }}>{verdict.disclaimer}</p>
                </div>
              ) : !verdictError && (
                <div className="card" style={{ padding: "var(--space-8)", textAlign: "center", border: "1px dashed var(--color-border)" }}>
                  <div style={{ width: 48, height: 48, borderRadius: "var(--radius-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--text-xl)", margin: "0 auto var(--space-4)" }}>🤖</div>
                  <p className="text-secondary">Analyzing application with AI models…</p>
                </div>
              )}

              <h4 className="panel-title" style={{ marginTop: "var(--space-6)" }}>Decision History</h4>
              {selected.history.length === 0 ? (
                <div className="alert alert-info">
                  <div className="alert-icon">ℹ️</div>
                  <div className="alert-content">
                    <div className="alert-title">No Decisions Yet</div>
                    This application has not been reviewed yet.
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                  {selected.history.map((h, i) => {
                    const cfg = STATUS_CONFIG[h.newStatus] || { color: "neutral", icon: "❓" };
                    return (
                      <div key={i} className="card" style={{ padding: "var(--space-4)", display: "flex", alignItems: "center", gap: "var(--space-4)", flexWrap: "wrap" }}>
                        <span className={`badge badge-${cfg.color}`}>{cfg.icon} {h.previousStatus} → {h.newStatus}</span>
                        <div className="text-secondary" style={{ flex: 1 }}>{h.reason}</div>
                        <span className="text-muted text-xs">{new Date(h.decidedAt).toLocaleString("en-IN")}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {!finalized && (
                <div>
                  <div style={{ marginTop: "var(--space-8)", paddingTop: "var(--space-6)", borderTop: "1px solid var(--color-border)" }}>
                    <h4 className="panel-title">Record Decision</h4>
                    {confirming ? (
                      <>
                        <div className="alert alert-warning" style={{ marginBottom: "var(--space-4)" }}>
                          <div className="alert-icon">⚠️</div>
                          <div className="alert-content">
                            <div className="alert-title">Confirm Decision</div>
                            You are about to mark this application as <strong>{decision}</strong>. This action cannot be undone.
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "var(--space-4)" }}>
                          <button className="btn btn-primary btn-lg" disabled={submitting} onClick={submitDecision}>
                            {submitting ? (
                              <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-2)" }}>
                                <span className="btn-loading" />
                                Saving…
                              </span>
                            ) : (
                              "Confirm Decision"
                            )}
                          </button>
                          <button className="btn btn-secondary btn-lg" onClick={() => setConfirming(false)}>Cancel</button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="form-row" style={{ gap: "var(--space-6)" }}>
                          <div className="form-group" style={{ margin: 0, flex: 1 }}>
                            <label className="form-label" htmlFor="decision">Decision</label>
                            <select id="decision" className="form-select" value={decision} onChange={(e) => setDecision(e.target.value)}>
                              {DECISIONS.map((d) => (
                                <option key={d.value} value={d.value}>{d.icon} {d.label}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="form-group" style={{ marginTop: "var(--space-4)" }}>
                          <label className="form-label" htmlFor="reason">Reason / Explanation *</label>
                          <textarea id="reason" className="form-textarea" value={reason} onChange={(e) => setReason(e.target.value)} rows="4" placeholder="Provide a clear explanation for your decision…" required />
                        </div>
                        <button className="btn btn-primary btn-lg" style={{ marginTop: "var(--space-4)" }} onClick={() => setConfirming(true)}>
                          Review Decision
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
              {finalized && (
                <div className="alert alert-info" style={{ marginTop: "var(--space-6)" }}>
                  <div className="alert-icon">ℹ️</div>
                  <div className="alert-content">
                    <div className="alert-title">Finalized</div>
                    This application is finalized and cannot be changed.
                  </div>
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