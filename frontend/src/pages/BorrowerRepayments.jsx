import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api.js";

const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const STATUS_CONFIG = {
  PAID: { label: "Paid", color: "success", icon: "✅" },
  PARTIALLY_PAID: { label: "Partially Paid", color: "warning", icon: "⏳" },
  OVERDUE: { label: "Overdue", color: "danger", icon: "🔴" },
  PENDING: { label: "Pending", color: "primary", icon: "⏳" },
  UPCOMING: { label: "Upcoming", color: "neutral", icon: "📅" },
};

const PAYOFF_STATUS_CONFIG = {
  PENDING: { label: "Pending", color: "warning" },
  APPROVED: { label: "Approved", color: "success" },
  REJECTED: { label: "Rejected", color: "danger" },
  PAID: { label: "Paid", color: "primary" },
};

export default function BorrowerRepayments() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  const [loans, setLoans] = useState([]);
  const [selected, setSelected] = useState(null);
  const [payoffs, setPayoffs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [payAmount, setPayAmount] = useState({});
  const [paying, setPaying] = useState(null);
  const [partialAmount, setPartialAmount] = useState("");
  const [requesting, setRequesting] = useState(false);

  const loadPayoffs = useCallback(() => {
    API.borrowerPayoffs()
      .then((d) => setPayoffs(d.requests))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    if (user.role !== "borrower") { navigate("/dashboard"); return; }
    API.borrowerRepayments()
      .then((d) => setLoans(d.loans))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    loadPayoffs();
  }, [user, navigate, loadPayoffs]);

  const openLoan = async (loanId) => {
    setError(""); setNotice("");
    try {
      const d = await API.borrowerRepaymentDetail(loanId);
      setSelected(d.repayment);
    } catch (e) { setError(e.message); }
  };

  const payInstallment = async (rep) => {
    setError(""); setNotice("");
    const amt = Number(payAmount[rep.id]);
    if (!amt || amt <= 0) { setError("Enter a positive payment amount."); return; }
    setPaying(rep.id);
    try {
      await API.borrowerPay(rep.id, amt);
      setNotice(`Simulated payment of ${inr(amt)} recorded.`);
      setPayAmount((p) => ({ ...p, [rep.id]: "" }));
      const d = await API.borrowerRepaymentDetail(selected.loan.id);
      setSelected(d.repayment);
    } catch (e) { setError(e.message); }
    finally { setPaying(null); }
  };

  const requestPayoff = async (type) => {
    setError(""); setNotice("");
    if (type === "PARTIAL") {
      const amt = Number(partialAmount);
      if (!amt || amt <= 0) { setError("Enter a positive amount to prepay."); return; }
    }
    setRequesting(true);
    try {
      await API.borrowerCreatePayoff({
        loanId: selected.loan.id,
        type,
        amount: type === "PARTIAL" ? Number(partialAmount) : undefined,
      });
      setNotice(type === "FULL"
        ? "Full payoff request sent to your lender for approval."
        : `Partial prepay request of ${inr(partialAmount)} sent to your lender for approval.`);
      setPartialAmount("");
      loadPayoffs();
    } catch (e) { setError(e.message); }
    finally { setRequesting(false); }
  };

  const payApproved = async (req) => {
    setError(""); setNotice("");
    setRequesting(true);
    try {
      const d = await API.borrowerPayPayoff(req.id);
      setNotice(`Simulated payoff of ${inr(d.paidAmount)} recorded. Remaining balance: ${inr(d.remainingBalance)}.`);
      loadPayoffs();
      const det = await API.borrowerRepaymentDetail(selected.loan.id);
      setSelected(det.repayment);
    } catch (e) { setError(e.message); }
    finally { setRequesting(false); }
  };

  if (!user || user.role !== "borrower") return null;

  const loanPayoffs = selected
    ? payoffs.filter((p) => p.loanApplicationId === selected.loan.id)
    : [];

  return (
    <main className="dash-wrap" role="main">
      {/* Page Header */}
      <div className="page-header animate-fade">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "var(--space-6)", flexWrap: "wrap" }}>
          <div>
            <h1 className="page-title">My <span>Repayments</span></h1>
            <p className="page-subtitle">See how much you have paid, what is left, and pay off early if you want.</p>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger animate-slide-up" role="alert">{error}</div>}
      {notice && <div className="alert alert-success animate-slide-up" role="alert">{notice}</div>}

      {loading ? (
        <div className="stats-grid">
          {[0, 1, 2].map((i) => (
            <div key={i} className="stat-card skeleton" style={{ height: 140 }} />
          ))}
        </div>
      ) : loans.length === 0 ? (
        <div className="card animate-slide-up" style={{ padding: "var(--sp-12)", textAlign: "center" }}>
          <div style={{ width: 80, height: 80, borderRadius: "var(--r-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-3xl)", margin: "0 auto var(--sp-6)" }}>💳</div>
          <h2 style={{ fontSize: "var(--fs-2xl)", marginBottom: "var(--sp-3)" }}>No Active Repayments</h2>
          <p className="text-tertiary" style={{ marginBottom: "var(--sp-6)", maxWidth: 400, margin: "0 auto var(--sp-6)" }}>
            You don't have any fully funded loans with repayment schedules yet. Once a loan is fully funded, your repayment schedule will appear here.
          </p>
        </div>
      ) : (
        <>
          {/* Loans Overview Table */}
          <div className="card animate-slide-up" style={{ overflow: "hidden" }}>
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Loan</th>
                    <th>Loan Amount</th>
                    <th>Monthly EMI</th>
                    <th>Total Payments</th>
                    <th>Paid</th>
                    <th>Left</th>
                    <th>Remaining Balance</th>
                    <th>Next Due</th>
                    <th style={{ width: 60 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {loans.map((l) => (
                    <tr key={l.loan.id} style={{ cursor: "pointer" }} onClick={() => openLoan(l.loan.id)}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                          <span className="mono" style={{ fontSize: "var(--fs-base)" }}>{l.loan.id.slice(-8)}</span>
                        </div>
                      </td>
                      <td>{inr(l.loan.requestedAmount)}</td>
                      <td>{inr(l.loan.monthlyEMI)}</td>
                      <td>{l.summary.totalInstallments}</td>
                      <td><span className="font-semibold text-success">{l.summary.paidInstallments}</span></td>
                      <td>{l.summary.paymentsLeft}</td>
                      <td className="font-semibold">{inr(l.summary.remainingAmount)}</td>
                      <td>{l.summary.nextDueDate ? new Date(l.summary.nextDueDate).toLocaleDateString("en-IN") : <span className="text-muted">—</span>}</td>
                      <td style={{ textAlign: "center" }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Selected Loan Detail */}
          {selected && (
            <div className="card animate-scale" style={{ marginTop: "var(--space-8)" }}>
              <div className="card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--space-4)" }}>
                <div>
                  <h3 className="panel-title" style={{ margin: 0, fontSize: "var(--fs-xl)" }}>
                    Loan <span className="mono" style={{ fontSize: "var(--fs-base)", color: "var(--color-text-tertiary)" }}>{selected.loan.id.slice(-8)}</span>
                  </h3>
                  <p className="text-tertiary text-sm" style={{ marginTop: "var(--space-1)" }}>Monthly EMI: {inr(selected.loan.monthlyEMI)} · {selected.summary.paymentsLeft} payments left</p>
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
                {/* Summary Cards */}
                <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "var(--space-5)", marginBottom: "var(--space-6)" }}>
                  <div className="metric-card">
                    <div className="metric-label">Loan Amount</div>
                    <div className="metric-value">{inr(selected.loan.requestedAmount)}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Monthly EMI</div>
                    <div className="metric-value brand">{inr(selected.loan.monthlyEMI)}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Total Payments</div>
                    <div className="metric-value">{selected.summary.totalInstallments}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Payments Made</div>
                    <div className="metric-value success">{selected.summary.paidInstallments}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Payments Left</div>
                    <div className="metric-value warning">{selected.summary.paymentsLeft}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Total Paid</div>
                    <div className="metric-value">{inr(selected.summary.totalAmountPaid)}</div>
                  </div>
                  <div className="metric-card highlight">
                    <div className="metric-label">Remaining Balance</div>
                    <div className="metric-value danger">{inr(selected.summary.remainingAmount)}</div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label">Next Due</div>
                    <div className="metric-value">
                      {selected.summary.nextDueDate
                        ? inr(selected.summary.nextEmiAmount) + " · " + new Date(selected.summary.nextDueDate).toLocaleDateString("en-IN")
                        : <span className="text-muted">—</span>}
                    </div>
                  </div>
                </div>

                {/* Early Payoff Section */}
                {selected.summary.remainingAmount > 0 && (
                  <div className="card" style={{ background: "var(--color-success-subtle)", border: "1px solid var(--color-success)", borderRadius: "var(--r-xl)", padding: "var(--sp-6)", marginBottom: "var(--space-6)" }}>
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "var(--space-4)", marginBottom: "var(--space-4)" }}>
                      <div style={{ width: 44, height: 44, borderRadius: "var(--r-lg)", background: "var(--color-success)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-inverse)", flexShrink: 0, fontSize: "var(--fs-lg)" }}>⚡</div>
                      <div style={{ flex: 1 }}>
                        <h4 style={{ margin: "0 0 var(--space-2)", color: "var(--color-success)", fontSize: "var(--fs-lg)" }}>Pay Off Early</h4>
                        <p className="text-secondary" style={{ margin: 0, lineHeight: "var(--lh-relaxed)" }}>
                          Request your lender to close the loan early. Once approved, you can pay the full remaining balance or a part of it to save on interest.
                        </p>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "var(--space-4)", flexWrap: "wrap", alignItems: "flex-end" }}>
                      <button
                        className="btn btn-success"
                        style={{ width: "auto", minWidth: 260 }}
                        disabled={requesting || loanPayoffs.some((p) => p.status === "PENDING" || p.status === "APPROVED")}
                        onClick={() => requestPayoff("FULL")}
                      >
                        {requesting && loanPayoffs.some((p) => p.status === "PENDING" || p.status === "APPROVED") ? "Request Sent" : `Request Full Payoff (${inr(selected.summary.remainingAmount)})`}
                      </button>
                      <div style={{ display: "flex", gap: "var(--space-3)", alignItems: "flex-end", flex: 1, minWidth: 280 }}>
                        <div className="form-field" style={{ flex: 1, minWidth: 180 }}>
                          <label htmlFor="partialAmount" className="form-label">Partial Amount</label>
                          <div className="input-wrapper">
                            <span className="input-icon">₹</span>
                            <input
                              id="partialAmount"
                              type="number"
                              placeholder="Enter amount"
                              style={{ width: "100%" }}
                              value={partialAmount}
                              onChange={(e) => setPartialAmount(e.target.value)}
                              className="form-input"
                              inputMode="numeric"
                              disabled={requesting || loanPayoffs.some((p) => p.status === "PENDING" || p.status === "APPROVED")}
                            />
                          </div>
                        </div>
                        <button
                          className="btn btn-ghost"
                          style={{ width: "auto", minWidth: 160 }}
                          disabled={requesting || loanPayoffs.some((p) => p.status === "PENDING" || p.status === "APPROVED")}
                          onClick={() => requestPayoff("PARTIAL")}
                        >
                          Request Partial
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Payoff Requests History */}
                {loanPayoffs.length > 0 && (
                  <div style={{ marginBottom: "var(--space-6)" }}>
                    <h4 style={{ margin: "0 0 var(--space-4)", fontSize: "var(--fs-lg)", color: "var(--color-text)" }}>Your Payoff Requests</h4>
                    <div className="table-container">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Type</th>
                            <th>Amount</th>
                            <th>Status</th>
                            <th>Lender Note</th>
                            <th style={{ width: 120 }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {loanPayoffs.map((p) => {
                            const statusCfg = PAYOFF_STATUS_CONFIG[p.status] || { label: p.status, color: "neutral" };
                            return (
                              <tr key={p.id}>
                                <td>{p.type === "FULL" ? "Full Payoff" : "Partial"}</td>
                                <td>{inr(p.requestedAmount)}</td>
                                <td>
                                  <span className={`badge badge-${statusCfg.color}`}>
                                    {statusCfg.label}
                                  </span>
                                </td>
                                <td>{p.decisionNote || <span className="text-muted">—</span>}</td>
                                <td>
                                  {p.status === "APPROVED" && (
                                    <button
                                      className="btn btn-success btn-sm"
                                      disabled={requesting}
                                      onClick={() => payApproved(p)}
                                      style={{ width: "auto" }}
                                    >
                                      Pay Now
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Installment Schedule */}
                <div>
                  <h4 style={{ margin: "0 0 var(--space-4)", fontSize: "var(--fs-lg)", color: "var(--color-text)" }}>Payment Schedule</h4>
                  <div className="table-container">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Due Date</th>
                          <th>EMI</th>
                          <th>Principal</th>
                          <th>Interest</th>
                          <th>Paid</th>
                          <th>Status</th>
                          <th style={{ width: 180 }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.installments.map((r) => {
                          const statusCfg = STATUS_CONFIG[r.status] || { label: r.status, color: "neutral", icon: "❓" };
                          const canPay = r.status !== "PAID";
                          return (
                            <tr key={r.id}>
                              <td className="mono">{r.installmentNumber}</td>
                              <td>{new Date(r.dueDate).toLocaleDateString("en-IN")}</td>
                              <td>{inr(r.emiAmount)}</td>
                              <td>{inr(r.principalAmount)}</td>
                              <td>{inr(r.interestAmount)}</td>
                              <td>{inr(r.paidAmount)}</td>
                              <td>
                                <span className={`badge badge-${statusCfg.color}`}>
                                  {statusCfg.icon} {statusCfg.label}
                                </span>
                              </td>
                              <td>
                                {canPay && (
                                  <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
                                    <input
                                      type="number"
                                      placeholder="Amount"
                                      style={{ width: "100px", padding: "var(--sp-2) var(--sp-3)", background: "var(--bg-2)", border: "1px solid var(--color-border)", borderRadius: "var(--r-md)", color: "var(--color-text)", fontSize: "var(--fs-sm)" }}
                                      value={payAmount[r.id] || ""}
                                      onChange={(e) => setPayAmount((p) => ({ ...p, [r.id]: e.target.value }))}
                                      inputMode="numeric"
                                    />
                                    <button
                                      className="btn btn-primary btn-sm"
                                      disabled={paying === r.id}
                                      onClick={() => payInstallment(r)}
                                      style={{ width: "auto", padding: "var(--sp-2) var(--sp-4)" }}
                                    >
                                      {paying === r.id ? (
                                        <svg className="btn-spinner" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                          <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                                          <path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round" />
                                        </svg>
                                      ) : "Pay"}
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {selected.note && (
                  <p className="form-hint" style={{ marginTop: "var(--space-4)" }}>{selected.note}</p>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}