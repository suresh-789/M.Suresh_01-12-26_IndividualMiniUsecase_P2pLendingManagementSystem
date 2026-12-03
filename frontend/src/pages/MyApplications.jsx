import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import API from "../api.js";

const inr = (n) =>
  n == null ? "—" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const STATUS_CONFIG = {
  PENDING: { label: "Pending", color: "warning", icon: "⏳" },
  APPROVED: { label: "Approved", color: "success", icon: "✅" },
  REJECTED: { label: "Rejected", color: "danger", icon: "❌" },
  ADDITIONAL_INFO_REQUIRED: { label: "Needs Info", color: "primary", icon: "ℹ️" },
};

const FUNDING_CONFIG = {
  NOT_FUNDED: { label: "Awaiting Lenders", color: "neutral", icon: "🔍" },
  PARTIALLY_FUNDED: { label: "Partially Funded", color: "warning", icon: "⏳" },
  FULLY_FUNDED: { label: "Fully Funded", color: "success", icon: "💰" },
};

const REPAYMENT_CONFIG = {
  PENDING: { label: "Not Started", color: "neutral", icon: "⏸️" },
  ACTIVE: { label: "Repaying", color: "primary", icon: "🔄" },
  COMPLETED: { label: "Fully Repaid", color: "success", icon: "✅" },
};

export default function MyApplications() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  const [apps, setApps] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    if (user.role !== "borrower") { navigate("/dashboard"); return; }
    API.myLoans()
      .then((d) => setApps(d.applications))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [user, navigate]);

  if (!user || user.role !== "borrower") return null;

  const stats = {
    total: apps.length,
    approved: apps.filter(a => a.status === "APPROVED").length,
    pending: apps.filter(a => a.status === "PENDING").length,
    totalRequested: apps.reduce((s, a) => s + (a.requestedAmount || 0), 0),
    totalFunded: apps.reduce((s, a) => s + (a.fundedAmount || 0), 0),
  };

  return (
    <main className="dash-wrap" role="main">
      {/* Page Header */}
      <div className="page-header animate-fade">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "var(--space-6)", flexWrap: "wrap" }}>
          <div>
            <h1 className="page-title">My Loan <span>Applications</span></h1>
            <p className="page-subtitle">Track the status of your loan requests across admin approval, lender funding, and repayment.</p>
          </div>
          <Link to="/apply" className="btn btn-primary">
            <span>➕</span> Apply for Loan
          </Link>
        </div>
      </div>

      {/* Stats Overview */}
      <div className="stats-grid animate-slide-up">
        <div className="stat-card">
          <div className="stat-icon primary">📂</div>
          <div className="stat-value">{stats.total}</div>
          <div className="stat-label">Total Applications</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon success">✅</div>
          <div className="stat-value">{stats.approved}</div>
          <div className="stat-label">Approved</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon warning">⏳</div>
          <div className="stat-value">{stats.pending}</div>
          <div className="stat-label">Pending Review</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon primary">💰</div>
          <div className="stat-value">{inr(stats.totalRequested)}</div>
          <div className="stat-label">Total Requested</div>
        </div>
      </div>

      {error && <div className="alert alert-danger animate-slide-up" role="alert">{error}</div>}

      {loading ? (
        <div className="stats-grid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="stat-card skeleton" style={{ height: 140 }} />
          ))}
        </div>
      ) : apps.length === 0 ? (
        <div className="card animate-slide-up" style={{ padding: "var(--sp-12)", textAlign: "center" }}>
          <div style={{ width: 80, height: 80, borderRadius: "var(--r-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-3xl)", margin: "0 auto var(--sp-6)" }}>📂</div>
          <h2 style={{ fontSize: "var(--fs-2xl)", marginBottom: "var(--sp-3)" }}>No Applications Yet</h2>
          <p className="text-tertiary" style={{ marginBottom: "var(--sp-6)", maxWidth: 400, margin: "0 auto var(--sp-6)" }}>
            You haven't submitted any loan applications yet. Get started by applying for your first loan.
          </p>
          <Link to="/apply" className="btn btn-primary btn-lg">Apply for Your First Loan</Link>
        </div>
      ) : (
        <>
          {/* Applications Table */}
          <div className="card animate-slide-up" style={{ overflow: "hidden" }}>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Application</th>
                    <th>Amount</th>
                    <th>Purpose</th>
                    <th>Rate</th>
                    <th>Tenure</th>
                    <th>EMI</th>
                    <th>Admin Status</th>
                    <th>Lender Status</th>
                    <th>Repayment</th>
                    <th style={{ width: 60 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {apps.map((a) => {
                    const statusCfg = STATUS_CONFIG[a.status] || { label: a.status, color: "neutral", icon: "❓" };
                    const fundingCfg = FUNDING_CONFIG[a.fundingStatus] || { label: a.fundingStatus, color: "neutral", icon: "❓" };
                    const repaymentCfg = REPAYMENT_CONFIG[a.repaymentStatus] || { label: a.repaymentStatus, color: "neutral", icon: "❓" };
                    return (
                      <tr key={a.id} style={{ cursor: "pointer" }} onClick={() => setSelected(a)}>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                            <span className="mono" style={{ fontSize: "var(--fs-base)" }}>{a.id.slice(-8)}</span>
                            <span className="text-muted text-xs">{new Date(a.createdAt).toLocaleDateString("en-IN")}</span>
                          </div>
                        </td>
                        <td className="font-semibold">{inr(a.requestedAmount)}</td>
                        <td style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.loanPurpose}</td>
                        <td><span className="badge badge-primary">{a.interestRate}%</span></td>
                        <td>{a.tenureMonths} mo</td>
                        <td>{inr(a.monthlyEMI)}</td>
                        <td>
                          <span className={`badge badge-${statusCfg.color}`}>
                            {statusCfg.icon} {statusCfg.label}
                          </span>
                        </td>
                        <td>
                          <span className={`badge badge-${fundingCfg.color}`}>
                            {fundingCfg.icon} {fundingCfg.label}
                            {a.fundingStatus === "PARTIALLY_FUNDED" && <span style={{ marginLeft: "var(--space-2)" }}>({a.fundingPercent}%)</span>}
                          </span>
                        </td>
                        <td>
                          <span className={`badge badge-${repaymentCfg.color}`}>
                            {repaymentCfg.icon} {repaymentCfg.label}
                          </span>
                        </td>
                        <td style={{ textAlign: "center", color: "var(--color-text-muted)" }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detail Modal/Panel */}
          {selected && (
            <div className="card animate-scale" style={{ marginTop: "var(--space-8)", maxWidth: 800, margin: "var(--space-8) auto 0" }}>
              <div className="card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--space-4)" }}>
                <div>
                  <h3 className="panel-title" style={{ margin: 0, fontSize: "var(--fs-xl)" }}>
                    Application Details <span className="mono" style={{ fontSize: "var(--fs-base)", color: "var(--color-text-tertiary)" }}>{selected.id.slice(-8)}</span>
                  </h3>
                  <p className="text-tertiary text-sm" style={{ marginTop: "var(--space-1)" }}>Applied on {new Date(selected.createdAt).toLocaleString("en-IN")}</p>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                  Close
                </button>
              </div>

              <div className="card-body">
                <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--space-5)", marginBottom: "var(--space-6)" }}>
                  <div className="metric-card">
                    <div className="metric-label">Loan Amount</div>
                    <div className="metric-value">{inr(selected.requestedAmount)}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Interest Rate</div>
                    <div className="metric-value brand">{selected.interestRate}%</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Tenure</div>
                    <div className="metric-value">{selected.tenureMonths} months</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Monthly EMI</div>
                    <div className="metric-value success">{inr(selected.monthlyEMI)}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Total Interest</div>
                    <div className="metric-value">{inr(selected.totalInterest)}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Total Repayment</div>
                    <div className="metric-value">{inr(selected.totalRepayment)}</div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "var(--space-4)", flexWrap: "wrap", marginBottom: "var(--space-6)" }}>
                  <span className={`badge badge-${STATUS_CONFIG[selected.status]?.color || "neutral"}`}>
                    {STATUS_CONFIG[selected.status]?.icon} Admin: {STATUS_CONFIG[selected.status]?.label}
                  </span>
                  <span className={`badge badge-${FUNDING_CONFIG[selected.fundingStatus]?.color || "neutral"}`}>
                    {FUNDING_CONFIG[selected.fundingStatus]?.icon} Lender: {FUNDING_CONFIG[selected.fundingStatus]?.label}
                    {selected.fundingStatus === "PARTIALLY_FUNDED" && ` (${selected.fundingPercent}%)`}
                  </span>
                  <span className={`badge badge-${REPAYMENT_CONFIG[selected.repaymentStatus]?.color || "neutral"}`}>
                    {REPAYMENT_CONFIG[selected.repaymentStatus]?.icon} {REPAYMENT_CONFIG[selected.repaymentStatus]?.label}
                  </span>
                </div>

                {selected.explanation && (
                  <div className="alert alert-info" style={{ marginBottom: "var(--space-6)" }}>
                    <div className="alert-icon">ℹ️</div>
                    <div className="alert-content">
                      <div className="alert-title">Admin Explanation</div>
                      {selected.explanation}
                    </div>
                  </div>
                )}

                {selected.fundedAmount && selected.fundedAmount > 0 && (
                  <div style={{ marginBottom: "var(--space-6)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "var(--space-2)" }}>
                      <span className="text-secondary">Funding Progress</span>
                      <span className="font-semibold">{selected.fundingPercent}% · {inr(selected.fundedAmount)} of {inr(selected.requestedAmount)}</span>
                    </div>
                    <div className="progress">
                      <div className="progress-bar" style={{ width: `${selected.fundingPercent}%` }}></div>
                    </div>
                  </div>
                )}

                <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-4)" }}>
                  <div className="metric-card">
                    <div className="metric-label">Purpose</div>
                    <div className="metric-value">{selected.loanPurpose}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Funded Amount</div>
                    <div className="metric-value">{inr(selected.fundedAmount)}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Funding %</div>
                    <div className="metric-value">{selected.fundingPercent}%</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Last Updated</div>
                    <div className="metric-value">{new Date(selected.updatedAt).toLocaleString("en-IN")}</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}