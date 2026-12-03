import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api.js";

const inr = (n) =>
  n == null ? "—" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const STATUS_CONFIG = {
  PAID: { label: "Paid", color: "success", icon: "✅" },
  PARTIALLY_PAID: { label: "Partially Paid", color: "warning", icon: "⏳" },
  OVERDUE: { label: "Overdue", color: "danger", icon: "🔴" },
  PENDING: { label: "Pending", color: "primary", icon: "⏳" },
  UPCOMING: { label: "Upcoming", color: "neutral", icon: "📅" },
};

export default function AdminRepayments() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  const [stats, setStats] = useState(null);
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    if (user.role !== "admin") { navigate("/dashboard"); return; }
    API.adminRepaymentStats().then((d) => setStats(d.stats)).catch((e) => setError(e.message));
  }, [user, navigate]);

  const load = useCallback(() => {
    setLoading(true); setError("");
    const params = {};
    if (status !== "ALL") params.status = status;
    if (search) params.search = search;
    API.adminRepayments(params)
      .then((d) => setRows(d.repayments))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [status, search]);

  useEffect(() => { if (user?.role === "admin") load(); }, [user, load]);

  if (!user || user.role !== "admin") return null;

  const statCards = stats ? [
    { icon: "🏦", iconBg: "primary", value: stats.totalFundedLoans, label: "Funded Loans" },
    { icon: "📋", iconBg: "warning", value: stats.totalInstallments, label: "Total Installments" },
    { icon: "✅", iconBg: "success", value: stats.paidInstallments, label: "Paid" },
    { icon: "⏳", iconBg: "primary", value: stats.pendingInstallments, label: "Pending" },
    { icon: "🔴", iconBg: "danger", value: stats.overdueInstallments, label: "Overdue", highlight: stats.overdueInstallments > 0 },
    { icon: "💰", iconBg: "success", value: inr(stats.totalRepaymentRecorded), label: "Total Repaid" },
    { icon: "💵", iconBg: "warning", value: inr(stats.outstandingPrincipal), label: "Outstanding Principal" },
  ] : [];

  return (
    <main className="dash-wrap" role="main">
      {/* Page Header */}
      <div className="page-header animate-fade">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "var(--space-6)", flexWrap: "wrap" }}>
          <div>
            <h1 className="page-title">Admin <span>Repayments</span></h1>
            <p className="page-subtitle">Monitor repayment schedules across all funded loans. Track collections, overdue installments, and outstanding balances.</p>
          </div>
          <span className="badge badge-primary">Admin</span>
        </div>
      </div>

      {error && <div className="alert alert-danger animate-slide-up" role="alert">{error}</div>}

      {/* Stats Overview */}
      {statCards.length > 0 && (
        <div className="stats-grid animate-slide-up" style={{ marginBottom: "var(--space-8)" }}>
          {statCards.map((s, i) => (
            <div key={i} className="stat-card" style={{ animationDelay: `${i * 40}ms` }}>
              <div className={`stat-icon ${s.iconBg}`}>{s.icon}</div>
              <div className="stat-value" style={{ color: s.highlight ? "var(--color-danger)" : "inherit" }}>{s.value}</div>
              <div className="stat-label">{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="card animate-slide-up" style={{ marginBottom: "var(--space-6)" }}>
        <div className="card-body" style={{ padding: "var(--space-5)" }}>
          <div className="form-row" style={{ gap: "var(--space-4)", flexWrap: "wrap", alignItems: "flex-end" }}>
            <div className="form-group" style={{ margin: 0, flex: 1, minWidth: 200 }}>
              <label htmlFor="status" className="form-label">Filter by Status</label>
              <select id="status" className="form-select" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="ALL">All Statuses</option>
                <option value="UPCOMING">Upcoming</option>
                <option value="PENDING">Pending</option>
                <option value="PAID">Paid</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="OVERDUE">Overdue</option>
              </select>
            </div>
            <div className="form-group" style={{ margin: 0, flex: 1, minWidth: 200 }}>
              <label htmlFor="search" className="form-label">Search by Loan Application ID</label>
              <input id="search" className="form-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Loan ID…" />
            </div>
          </div>
        </div>
      </div>

      {/* Repayments Table */}
      <div className="card animate-slide-up" style={{ overflow: "hidden" }}>
        <div className="card-header">
          <h3 className="panel-title">Installment Records</h3>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          {loading ? (
            <div style={{ padding: "var(--sp-12)", textAlign: "center" }}>
              <div className="btn-loading" style={{ width: 32, height: 32, margin: "0 auto" }} />
              <p className="text-tertiary" style={{ marginTop: "var(--space-4)" }}>Loading repayment records…</p>
            </div>
          ) : rows.length === 0 ? (
            <div style={{ padding: "var(--sp-12)", textAlign: "center" }}>
              <div style={{ width: 64, height: 64, borderRadius: "var(--r-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-2xl)", margin: "0 auto var(--sp-4)" }}>📋</div>
              <h4 style={{ marginBottom: "var(--space-2)" }}>No Repayment Records Found</h4>
              <p className="text-tertiary" style={{ maxWidth: 400, margin: "0 auto" }}>
                No installment records match your current filters. Try adjusting the status filter or search.
              </p>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Loan</th>
                    <th>#</th>
                    <th>Due Date</th>
                    <th>EMI Amount</th>
                    <th>Paid Amount</th>
                    <th>Status</th>
                    <th style={{ width: 80 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => {
                    const statusCfg = STATUS_CONFIG[r.status] || { label: r.status, color: "neutral", icon: "❓" };
                    return (
                      <tr key={r.id} style={{ animationDelay: `${idx * 20}ms` }} className="animate-slide-up">
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                            <span className="mono" style={{ fontSize: "var(--fs-base)" }}>{r.loanApplicationId.slice(-8)}</span>
                          </div>
                        </td>
                        <td className="mono">{r.installmentNumber}</td>
                        <td>{new Date(r.dueDate).toLocaleDateString("en-IN")}</td>
                        <td className="font-semibold">{inr(r.emiAmount)}</td>
                        <td>{inr(r.paidAmount)}</td>
                        <td>
                          <span className={`badge badge-${statusCfg.color}`}>
                            {statusCfg.icon} {statusCfg.label}
                          </span>
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => setSelected(r)}>View</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Selected Installment Detail */}
      {selected && (
        <div className="card animate-scale" style={{ marginTop: "var(--space-8)" }}>
          <div className="card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--space-4)" }}>
            <div>
              <h3 className="panel-title" style={{ margin: 0, fontSize: "var(--fs-xl)" }}>
                Installment <span className="mono" style={{ fontSize: "var(--fs-base)", color: "var(--color-text-tertiary)" }}>#{selected.installmentNumber}</span>
              </h3>
              <p className="text-tertiary text-sm" style={{ marginTop: "var(--space-1)" }}>Loan: {selected.loanApplicationId.slice(-8)}</p>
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
            <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-5)", marginBottom: "var(--space-6)" }}>
              <div className="metric-card">
                <div className="metric-label">Loan Application</div>
                <div className="metric-value mono">{selected.loanApplicationId.slice(-8)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Due Date</div>
                <div className="metric-value">{new Date(selected.dueDate).toLocaleDateString("en-IN")}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Opening Balance</div>
                <div className="metric-value">{inr(selected.openingBalance)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Principal Component</div>
                <div className="metric-value">{inr(selected.principalAmount)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Interest Component</div>
                <div className="metric-value">{inr(selected.interestAmount)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">EMI Amount</div>
                <div className="metric-value brand">{inr(selected.emiAmount)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Amount Paid</div>
                <div className="metric-value success">{inr(selected.paidAmount)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Outstanding</div>
                <div className="metric-value warning">{inr(selected.outstandingAmount)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Status</div>
                <div className="metric-value">
                  <span className={`badge badge-${STATUS_CONFIG[selected.status]?.color || "neutral"}`}>
                    {STATUS_CONFIG[selected.status]?.icon} {STATUS_CONFIG[selected.status]?.label}
                  </span>
                </div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Paid Date</div>
                <div className="metric-value">
                  {selected.paidDate
                    ? new Date(selected.paidDate).toLocaleString("en-IN")
                    : <span className="text-muted">—</span>}
                </div>
              </div>
            </div>

            <div className="alert alert-info">
              <div className="alert-icon">ℹ️</div>
              <div className="alert-content">
                <div className="alert-title">Read-Only View</div>
                Admins can view repayment records but cannot alter borrower payments. Payment actions are performed by borrowers on their repayment page.
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}