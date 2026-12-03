import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api.js";

const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const INVESTMENT_STATUS_CONFIG = {
  ACTIVE: { label: "Active", color: "success", icon: "🟢" },
  COMPLETED: { label: "Completed", color: "primary", icon: "✅" },
  CANCELLED: { label: "Cancelled", color: "danger", icon: "❌" },
};

const PAYOFF_STATUS_CONFIG = {
  PENDING: { label: "Pending", color: "warning", icon: "⏳" },
  APPROVED: { label: "Approved", color: "success", icon: "✅" },
  REJECTED: { label: "Rejected", color: "danger", icon: "❌" },
  PAID: { label: "Paid", color: "primary", icon: "💰" },
};

const REPAYMENT_STATUS_CONFIG = {
  PAID: { label: "Paid", color: "success", icon: "✅" },
  PARTIALLY_PAID: { label: "Partially Paid", color: "warning", icon: "⏳" },
  OVERDUE: { label: "Overdue", color: "danger", icon: "🔴" },
  PENDING: { label: "Pending", color: "primary", icon: "⏳" },
  UPCOMING: { label: "Upcoming", color: "neutral", icon: "📅" },
};

export default function LenderRepayments() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [payoffs, setPayoffs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rejecting, setRejecting] = useState(null);
  const [rejectNote, setRejectNote] = useState("");
  const [acting, setActing] = useState(null);

  const loadPayoffs = useCallback(() => {
    API.lenderPayoffs()
      .then((d) => setPayoffs(d.requests))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    if (user.role !== "lender") { navigate("/dashboard"); return; }
    API.lenderRepayments()
      .then((d) => setRows(d.repayments))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    loadPayoffs();
  }, [user, navigate, loadPayoffs]);

  const openDetail = async (investmentId) => {
    setError("");
    try {
      const d = await API.lenderRepaymentDetail(investmentId);
      setSelected(d.repayment);
    } catch (e) { setError(e.message); }
  };

  const decide = async (req, status) => {
    setError(""); setNotice("");
    if (status === "REJECTED" && !rejectNote.trim()) {
      setError("Enter a reason before rejecting.");
      return;
    }
    setActing(req.id);
    try {
      await API.lenderDecidePayoff(req.id, { status, reason: rejectNote });
      setNotice(status === "APPROVED"
        ? `Approved ${inr(req.requestedAmount)} payoff for loan ${req.loanApplicationId.slice(-8)}.`
        : `Rejected payoff request for loan ${req.loanApplicationId.slice(-8)}.`);
      setRejecting(null);
      setRejectNote("");
      loadPayoffs();
    } catch (e) { setError(e.message); }
    finally { setActing(null); }
  };

  if (!user || user.role !== "lender") return null;

  const pending = payoffs.filter((p) => p.status === "PENDING");
  const history = payoffs.filter((p) => p.status !== "PENDING");

  return (
    <main className="dash-wrap" role="main">
      {/* Page Header */}
      <div className="page-header animate-fade">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "var(--space-6)", flexWrap: "wrap" }}>
          <div>
            <h1 className="page-title">Lender <span>Repayment Tracking</span></h1>
            <p className="page-subtitle">Proportional simulated allocations from your investments. Review payoff requests and track installment collections.</p>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger animate-slide-up" role="alert">{error}</div>}
      {notice && <div className="alert alert-success animate-slide-up" role="alert">{notice}</div>}

      {/* Early Payoff Requests */}
      <div className="card animate-slide-up">
        <div className="card-header">
          <h3 className="panel-title">Early Payoff Requests</h3>
        </div>
        <div className="card-body">
          <p className="text-secondary" style={{ marginBottom: "var(--space-6)" }}>
            Borrowers may request to close their loan early. Approve to allow them to pay the remaining balance.
          </p>

          {pending.length === 0 ? (
            <div style={{ padding: "var(--sp-8)", textAlign: "center", background: "var(--bg-2)", borderRadius: "var(--r-lg)", border: "1px dashed var(--color-border)" }}>
              <div style={{ width: 48, height: 48, borderRadius: "var(--r-full)", background: "var(--color-success-subtle)", color: "var(--color-success)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-xl)", margin: "0 auto var(--sp-4)" }}>✅</div>
              <h4 style={{ marginBottom: "var(--space-2)" }}>No Pending Payoff Requests</h4>
              <p className="text-tertiary">All borrowers are on their regular repayment schedule.</p>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Loan</th>
                    <th>Type</th>
                    <th>Amount</th>
                    <th>Borrower Note</th>
                    <th style={{ width: 200 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pending.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                          <span className="mono" style={{ fontSize: "var(--fs-base)" }}>{p.loanApplicationId.slice(-8)}</span>
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-primary">{p.type === "FULL" ? "Full Payoff" : "Partial"}</span>
                      </td>
                      <td className="font-semibold">{inr(p.requestedAmount)}</td>
                      <td style={{ maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.note || <span className="text-muted">—</span>}</td>
                      <td>
                        {rejecting === p.id ? (
                          <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
                            <input
                              type="text"
                              placeholder="Reason for rejection"
                              style={{ width: "180px", padding: "var(--sp-2) var(--sp-3)", background: "var(--bg-2)", border: "1px solid var(--color-border)", borderRadius: "var(--r-md)", color: "var(--color-text)", fontSize: "var(--fs-sm)" }}
                              value={rejectNote}
                              onChange={(e) => setRejectNote(e.target.value)}
                              autoFocus
                            />
                            <button
                              className="btn btn-danger btn-sm"
                              disabled={acting === p.id}
                              onClick={() => decide(p, "REJECTED")}
                              style={{ width: "auto" }}
                            >
                              {acting === p.id ? <svg className="btn-spinner" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10" strokeOpacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round"/></svg> : "Confirm"}
                            </button>
                            <button className="btn btn-ghost btn-sm" onClick={() => { setRejecting(null); setRejectNote(""); }} style={{ width: "auto" }}>Cancel</button>
                          </div>
                        ) : (
                          <div style={{ display: "flex", gap: "var(--space-2)" }}>
                            <button className="btn btn-success btn-sm" disabled={acting === p.id} onClick={() => decide(p, "APPROVED")} style={{ width: "auto" }}>
                              <span>✅</span> Approve
                            </button>
                            <button className="btn btn-ghost btn-sm" onClick={() => { setRejecting(p.id); setRejectNote(""); }} style={{ width: "auto" }}>
                              <span>❌</span> Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {history.length > 0 && (
            <div style={{ marginTop: "var(--space-8)" }}>
              <h4 className="panel-title" style={{ fontSize: "var(--fs-lg)", marginBottom: "var(--space-4)" }}>Past Requests</h4>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Loan</th>
                      <th>Type</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Decision Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((p) => {
                      const statusCfg = PAYOFF_STATUS_CONFIG[p.status] || { label: p.status, color: "neutral", icon: "❓" };
                      return (
                        <tr key={p.id}>
                          <td><span className="mono" style={{ fontSize: "var(--fs-base)" }}>{p.loanApplicationId.slice(-8)}</span></td>
                          <td><span className="badge badge-primary">{p.type === "FULL" ? "Full Payoff" : "Partial"}</span></td>
                          <td className="font-semibold">{inr(p.requestedAmount)}</td>
                          <td>
                            <span className={`badge badge-${statusCfg.color}`}>
                              {statusCfg.icon} {statusCfg.label}
                            </span>
                          </td>
                          <td style={{ maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.decisionNote || <span className="text-muted">—</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Repayment Schedule Overview */}
      <div className="card animate-slide-up" style={{ marginTop: "var(--space-8)", overflow: "hidden" }}>
        <div className="card-header">
          <h3 className="panel-title">Investment Repayment Overview</h3>
        </div>
        <div className="card-body" style={{ padding: 0 }}>
          {loading ? (
            <div style={{ padding: "var(--sp-12)", textAlign: "center" }}>
              <div className="btn-loading" style={{ width: 32, height: 32, margin: "0 auto" }} />
              <p className="text-tertiary" style={{ marginTop: "var(--sp-4)" }}>Loading repayment data…</p>
            </div>
          ) : rows.length === 0 ? (
            <div style={{ padding: "var(--sp-12)", textAlign: "center" }}>
              <div style={{ width: 64, height: 64, borderRadius: "var(--r-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-2xl)", margin: "0 auto var(--sp-4)" }}>💳</div>
              <h4 style={{ marginBottom: "var(--space-2)" }}>No Repayments to Track</h4>
              <p className="text-tertiary" style={{ maxWidth: 400, margin: "0 auto" }}>
                Repayment schedules appear once a loan is fully funded and the borrower begins payments.
              </p>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Investment</th>
                    <th>Loan</th>
                    <th>Invested</th>
                    <th>Share</th>
                    <th>Recorded</th>
                    <th>Outstanding</th>
                    <th>Status</th>
                    <th style={{ width: 80 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => {
                    const statusCfg = INVESTMENT_STATUS_CONFIG[r.investmentStatus] || { label: r.investmentStatus, color: "neutral", icon: "❓" };
                    return (
                      <tr key={r.investmentId} style={{ animationDelay: `${idx * 20}ms` }} className="animate-slide-up">
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                            <span className="mono" style={{ fontSize: "var(--fs-base)" }}>{r.investmentId.slice(-8)}</span>
                          </div>
                        </td>
                        <td><span className="mono" style={{ fontSize: "var(--fs-base)" }}>{r.loanApplicationId.slice(-8)}</span></td>
                        <td className="font-semibold">{inr(r.investedAmount)}</td>
                        <td>{r.proportionalShare}%</td>
                        <td className="text-success">{inr(r.recordedShare)}</td>
                        <td className="text-warning">{inr(r.outstandingShare)}</td>
                        <td>
                          <span className={`badge badge-${statusCfg.color}`}>
                            {statusCfg.icon} {statusCfg.label}
                          </span>
                        </td>
                        <td style={{ textAlign: "center" }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => openDetail(r.investmentId)}>View</button>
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

      {/* Selected Investment Detail */}
      {selected && (
        <div className="card animate-scale" style={{ marginTop: "var(--space-8)" }}>
          <div className="card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--space-4)" }}>
            <div>
              <h3 className="panel-title" style={{ margin: 0, fontSize: "var(--fs-xl)" }}>
                Investment <span className="mono" style={{ fontSize: "var(--fs-base)", color: "var(--color-text-tertiary)" }}>{selected.investmentId.slice(-8)}</span>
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
            {/* Investment Summary */}
            <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-5)", marginBottom: "var(--space-6)" }}>
              <div className="metric-card">
                <div className="metric-label">Invested Amount</div>
                <div className="metric-value">{inr(selected.investedAmount)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Total Loan Funded</div>
                <div className="metric-value">{inr(selected.totalFunded)}</div>
              </div>
              <div className="metric-card">
                <div className="metric-label">Your Proportional Share</div>
                <div className="metric-value brand">{selected.proportionalSharePercent}%</div>
              </div>
            </div>

            {/* Installment Schedule */}
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Due Date</th>
                    <th>Full EMI</th>
                    <th>Borrower Paid</th>
                    <th>Your Share</th>
                    <th>Outstanding Share</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.schedule.map((s) => {
                    const statusCfg = REPAYMENT_STATUS_CONFIG[s.status] || { label: s.status, color: "neutral", icon: "❓" };
                    return (
                      <tr key={s.installmentNumber}>
                        <td className="mono">{s.installmentNumber}</td>
                        <td>{new Date(s.dueDate).toLocaleDateString("en-IN")}</td>
                        <td>{inr(s.emiAmount)}</td>
                        <td>{inr(s.borrowerPaid)}</td>
                        <td className="font-semibold text-brand">{inr(s.lenderShare)}</td>
                        <td className="text-warning">{inr(s.outstandingShare)}</td>
                        <td>
                          <span className={`badge badge-${statusCfg.color}`}>
                            {statusCfg.icon} {statusCfg.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {selected.note && (
              <p className="form-hint" style={{ marginTop: "var(--space-4)" }}>{selected.note}</p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}