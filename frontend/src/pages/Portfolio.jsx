import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api.js";

const inr = (n) =>
  n == null ? "—" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const STATUS_CONFIG = {
  ACTIVE: { label: "Active", color: "success", icon: "🟢" },
  COMPLETED: { label: "Completed", color: "primary", icon: "✅" },
  CANCELLED: { label: "Cancelled", color: "danger", icon: "❌" },
};

const FUNDING_CONFIG = {
  NOT_FUNDED: { label: "Awaiting Lenders", color: "neutral", icon: "🔍" },
  PARTIALLY_FUNDED: { label: "Partially Funded", color: "warning", icon: "⏳" },
  FULLY_FUNDED: { label: "Fully Funded", color: "success", icon: "💰" },
};

export default function Portfolio() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  const [p, setP] = useState(null);
  const [invs, setInvs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    if (user.role !== "lender") { navigate("/dashboard"); return; }
    Promise.all([API.lenderPortfolio(), API.lenderInvestments()])
      .then(([pf, li]) => {
        setP(pf.portfolio);
        setInvs(li.investments);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [user, navigate]);

  if (!user || user.role !== "lender") return null;

  const stats = p ? [
    { icon: "💰", iconBg: "primary", value: inr(p.totalInvested), label: "Total Invested" },
    { icon: "💵", iconBg: "success", value: inr(p.remainingBudget), label: "Remaining Budget" },
    { icon: "📈", iconBg: "warning", value: p.numberOfInvestments, label: "Total Investments" },
    { icon: "🔥", iconBg: "danger", value: p.activeInvestments, label: "Active" },
    { icon: "✅", iconBg: "primary", value: p.completedInvestments, label: "Completed" },
    { icon: "📊", iconBg: "success", value: `${p.percentBudgetAllocated}%`, label: "Budget Allocated" },
    { icon: "🏦", iconBg: "warning", value: p.distinctLoanApplications, label: "Loans Invested In" },
    { icon: "📉", iconBg: "primary", value: `${p.investmentConcentration}%`, label: "Max Concentration" },
  ] : [];

  return (
    <main className="dash-wrap" role="main">
      {/* Page Header */}
      <div className="page-header animate-fade">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "var(--space-6)", flexWrap: "wrap" }}>
          <div>
            <h1 className="page-title">My Investment <span>Portfolio</span></h1>
            <p className="page-subtitle">Simulated investment commitments across approved loans. Track performance, distribution, and projected returns.</p>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger animate-slide-up" role="alert">{error}</div>}

      {loading ? (
        <div className="stats-grid">
          {stats.map((_, i) => (
            <div key={i} className="stat-card skeleton" style={{ height: 140 }} />
          ))}
        </div>
      ) : (
        <>
          {/* Stats Overview */}
          {stats.length > 0 && (
            <div className="stats-grid animate-slide-up">
              {stats.map((s, i) => (
                <div key={i} className="stat-card" style={{ animationDelay: `${i * 40}ms` }}>
                  <div className={`stat-icon ${s.iconBg}`}>{s.icon}</div>
                  <div className="stat-value">{s.value}</div>
                  <div className="stat-label">{s.label}</div>
                </div>
              ))}
            </div>
          )}

          {/* Distribution by Loan */}
          {p && p.distribution.length > 0 && (
            <div className="card animate-slide-up" style={{ marginTop: "var(--space-8)" }}>
              <div className="card-header">
                <h3 className="panel-title">Investment Distribution by Loan</h3>
              </div>
              <div className="card-body">
                {p.distribution.map((d, i) => (
                  <div key={d.loanApplicationId} className="distribution-item" style={{ marginBottom: "var(--space-4)", animationDelay: `${i * 30}ms` }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "var(--space-2)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                        <span className="mono" style={{ fontSize: "var(--fs-base)" }}>{d.loanApplicationId.slice(-8)}</span>
                        <span className="text-secondary" style={{ fontSize: "var(--fs-sm)" }}>{inr(d.amount)} ({d.percentOfInvested}%)</span>
                      </div>
                    </div>
                    <div className="progress" style={{ height: 10, borderRadius: "var(--r-full)" }}>
                      <div className="progress-bar" style={{ width: `${d.percentOfInvested}%` }}></div>
                    </div>
                  </div>
                ))}
                <p className="form-hint" style={{ marginTop: "var(--space-3)" }}>{p.projectedReturnsNote}</p>
              </div>
            </div>
          )}

          {/* Investments Table */}
          <div className="card animate-slide-up" style={{ marginTop: "var(--space-8)", overflow: "hidden" }}>
            <div className="card-header">
              <h3 className="panel-title">All Investments</h3>
            </div>
            <div className="card-body" style={{ padding: 0 }}>
              {invs.length === 0 ? (
                <div style={{ padding: "var(--sp-12)", textAlign: "center" }}>
                  <div style={{ width: 64, height: 64, borderRadius: "var(--r-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-2xl)", margin: "0 auto var(--sp-4)" }}>📈</div>
                  <h3 style={{ marginBottom: "var(--sp-2)" }}>No Investments Yet</h3>
                  <p className="text-tertiary" style={{ marginBottom: "var(--sp-6)", maxWidth: 400, margin: "0 auto var(--sp-6)" }}>
                    You haven't made any investments yet. Browse approved loans from the Lender Dashboard to start building your portfolio.
                  </p>
                  <a href="/lender" className="btn btn-primary">Browse Approved Loans</a>
                </div>
              ) : (
                <div className="table-container">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Investment</th>
                        <th>Loan</th>
                        <th>Amount</th>
                        <th>Rate</th>
                        <th>Tenure</th>
                        <th>Date</th>
                        <th>Status</th>
                        <th>Funding</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invs.map((i, idx) => {
                        const statusCfg = STATUS_CONFIG[i.investmentStatus] || { label: i.investmentStatus, color: "neutral", icon: "❓" };
                        const fundingCfg = FUNDING_CONFIG[i.funding?.fundingStatus] || { label: i.funding?.fundingStatus, color: "neutral", icon: "❓" };
                        return (
                          <tr key={i.id} style={{ animationDelay: `${idx * 20}ms` }} className="animate-slide-up">
                            <td>
                              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                                <span className="mono" style={{ fontSize: "var(--fs-base)" }}>{i.id.slice(-8)}</span>
                              </div>
                            </td>
                            <td><span className="mono" style={{ fontSize: "var(--fs-base)" }}>{i.loanApplicationId.slice(-8)}</span></td>
                            <td className="font-semibold">{inr(i.investedAmount)}</td>
                            <td><span className="badge badge-primary">{i.interestRate}%</span></td>
                            <td>{i.tenureMonths} mo</td>
                            <td>{new Date(i.createdAt).toLocaleDateString("en-IN")}</td>
                            <td>
                              <span className={`badge badge-${statusCfg.color}`}>
                                {statusCfg.icon} {statusCfg.label}
                              </span>
                            </td>
                            <td>
                              <span className={`badge badge-${fundingCfg.color}`}>
                                {fundingCfg.icon} {fundingCfg.label} ({i.funding?.fundingPercent}%)
                              </span>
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
        </>
      )}
    </main>
  );
}