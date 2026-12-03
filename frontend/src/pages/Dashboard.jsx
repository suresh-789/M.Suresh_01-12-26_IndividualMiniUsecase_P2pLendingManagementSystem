import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import API from "../api.js";
import Chatbot from "../components/Chatbot.jsx";

const inr = (n) =>
  n == null ? "—" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const STAT_COLORS = {
  pending: "warning",
  approved: "success",
  rejected: "danger",
  additional: "primary",
  active: "success",
  completed: "primary",
};

function StatCard({ icon, iconBg, value, label, trend, trendUp }) {
  return (
    <div className="stat-card animate-slide-up stagger-1">
      <div className={`stat-icon ${iconBg}`}>{icon}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {trend && (
        <div className={`stat-trend ${trendUp ? "up" : "down"}`}>
          {trendUp ? "↗" : "↘"} {trend}
        </div>
      )}
    </div>
  );
}

function ActionCard({ icon, iconBg, title, desc, to }) {
  return (
    <Link to={to} className="feature-card animate-slide-up stagger-2">
      <div className={`feature-icon ${iconBg}`}>{icon}</div>
      <div className="feature-title">{title}</div>
      <div className="feature-desc">{desc}</div>
    </Link>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    let alive = true;
    setLoading(true);
    setError("");

    const load =
      user.role === "admin"
        ? API.adminStats().then((r) => ({ kind: "admin", stats: r.stats }))
        : user.role === "lender"
        ? Promise.all([API.lenderDashboard(), API.lenderPortfolio()]).then(([d, p]) => ({
            kind: "lender",
            dash: d.dashboard,
            portfolio: p.portfolio,
          }))
        : API.myLoans().then((r) => ({ kind: "borrower", loans: r.applications || [] }));

    load
      .then((res) => { if (alive) setData(res); })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });

    return () => { alive = false; };
  }, [user, navigate]);

  if (!user) return null;

  const roleLabel = user.role.charAt(0).toUpperCase() + user.role.slice(1);

  return (
    <main className="dash-wrap" role="main">
      {/* Page Header */}
      <div className="page-header animate-fade">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "var(--space-6)", flexWrap: "wrap" }}>
          <div>
            <h1 className="page-title">Welcome back, <span>{user.firstName}</span></h1>
            <p className="page-subtitle">{roleLabel} Dashboard · Live overview of your account</p>
          </div>
          <span className="badge badge-primary">{roleLabel}</span>
        </div>
      </div>

      {error && <div className="alert alert-danger animate-slide-up" role="alert">{error}</div>}

      {loading ? (
        <div className="stats-grid">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="stat-card skeleton" style={{ height: 140 }} />
          ))}
        </div>
      ) : data?.kind === "admin" ? (
        <>
          <div className="stats-grid">
            <StatCard icon="📋" iconBg="primary" value={data.stats.total} label="Total Applications" />
            <StatCard icon="⏳" iconBg="warning" value={data.stats.pending} label="Pending Review" trend="+12%" trendUp={true} />
            <StatCard icon="✅" iconBg="success" value={data.stats.approved} label="Approved" />
            <StatCard icon="❌" iconBg="danger" value={data.stats.rejected} label="Rejected" />
            <StatCard icon="ℹ️" iconBg="primary" value={data.stats.additional} label="Needs Info" />
          </div>

          <div className="feature-grid" style={{ marginTop: "var(--space-8)" }}>
            <ActionCard
              icon="📋"
              iconBg="primary"
              title="Review Applications"
              desc="Approve or reject pending loan applications with AI-powered insights."
              to="/admin/applications"
            />
            <ActionCard
              icon="💳"
              iconBg="success"
              title="Manage Repayments"
              desc="Track and verify borrower repayments across all loans."
              to="/admin/repayments"
            />
            <ActionCard
              icon="👥"
              iconBg="warning"
              title="User Management"
              desc="View users, change roles, and manage accounts with AI profiles."
              to="/admin/users"
            />
          </div>
        </>
      ) : data?.kind === "lender" ? (
        <>
          <div className="stats-grid">
            <StatCard icon="💰" iconBg="primary" value={inr(data.dash.availableBudget)} label="Available Budget" />
            <StatCard icon="💵" iconBg="success" value={inr(data.portfolio.remainingBudget)} label="Remaining Budget" />
            <StatCard icon="📈" iconBg="warning" value={inr(data.portfolio.totalInvested)} label="Total Invested" />
            <StatCard icon="🔥" iconBg="danger" value={data.portfolio.activeInvestments} label="Active Investments" />
            <StatCard icon="📋" iconBg="primary" value={data.dash.totalApproved} label="Approved Loans" />
            <StatCard icon="📊" iconBg="success" value={`${data.portfolio.percentBudgetAllocated}%`} label="Budget Allocated" />
          </div>

          <div className="feature-grid" style={{ marginTop: "var(--space-8)" }}>
            <ActionCard
              icon="🏦"
              iconBg="primary"
              title="Browse & Invest"
              desc="AI-recommended and manual loan opportunities tailored to your preferences."
              to="/lender"
            />
            <ActionCard
              icon="📈"
              iconBg="success"
              title="My Portfolio"
              desc="Distribution, performance, and projected returns of your investments."
              to="/lender/portfolio"
            />
            <ActionCard
              icon="💳"
              iconBg="warning"
              title="Repayments"
              desc="Upcoming and past repayments on your loans with lender shares."
              to="/lender/repayments"
            />
          </div>
        </>
      ) : data?.kind === "borrower" ? (
        <>
          <div className="stats-grid">
            <StatCard icon="📂" iconBg="primary" value={data.loans.length} label="Total Applications" />
            <StatCard icon="✅" iconBg="success" value={data.loans.filter((l) => l.status === "APPROVED").length} label="Approved" />
            <StatCard icon="⏳" iconBg="warning" value={data.loans.filter((l) => l.status === "PENDING").length} label="Pending" />
            <StatCard icon="💰" iconBg="primary" value={inr(data.loans.reduce((s, l) => s + (l.requestedAmount || 0), 0))} label="Total Requested" />
          </div>

          <div className="feature-grid" style={{ marginTop: "var(--space-8)" }}>
            <ActionCard
              icon="📝"
              iconBg="primary"
              title="Apply for a Loan"
              desc="Check EMI, choose your interest rate, and submit a new application."
              to="/apply"
            />
            <ActionCard
              icon="📂"
              iconBg="success"
              title="My Applications"
              desc="Track status of all your applications with lender & repayment status."
              to="/my-applications"
            />
            <ActionCard
              icon="💳"
              iconBg="warning"
              title="Repayments"
              desc="View EMIs, pay early, and track payoff requests."
              to="/borrower/repayments"
            />
          </div>

          {data.loans.length > 0 && (
            <section className="panel animate-slide-up" style={{ marginTop: "var(--space-8)" }}>
              <h3 className="panel-title">Recent Applications</h3>
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>ID</th><th>Amount</th><th>Purpose</th><th>Tenure</th><th>EMI</th><th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.loans.slice(0, 5).map((l) => (
                      <tr key={l.id}>
                        <td className="mono">{l.id.slice(-8)}</td>
                        <td>{inr(l.requestedAmount)}</td>
                        <td>{l.loanPurpose}</td>
                        <td>{l.tenureMonths} mo</td>
                        <td>{inr(l.monthlyEMI)}</td>
                        <td>
                          <span className={`badge badge-${STAT_COLORS[l.status?.toLowerCase()] || "neutral"}`}>
                            {l.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      ) : null}

      <Chatbot role={user.role} />
    </main>
  );
}