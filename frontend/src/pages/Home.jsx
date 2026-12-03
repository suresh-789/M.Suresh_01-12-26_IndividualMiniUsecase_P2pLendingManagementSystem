import { Link } from "react-router-dom";

const STATS = [
  { num: "$12.4M", label: "Total Lent", icon: "💰" },
  { num: "3,200+", label: "Active Loans", icon: "📋" },
  { num: "8.5%", label: "Avg. Return", icon: "📈" },
  { num: "99.2%", label: "On-time Repayment", icon: "✅" },
];

const FEATURES = [
  { icon: "🏗️", iconBg: "primary", title: "Loan Origination", body: "Create, approve, and disburse loans with automated credit checks and borrower verification." },
  { icon: "🔄", iconBg: "success", title: "Automated Repayments", body: "Schedule EMI collection, track repayments, and send reminders automatically." },
  { icon: "📊", iconBg: "warning", title: "Portfolio Dashboard", body: "Real-time analytics on returns, defaults, and cash flow across your entire portfolio." },
  { icon: "🛡️", iconBg: "purple", title: "Risk Management", body: "Borrower scoring and risk tiers to help you make informed lending decisions." },
];

const TRUST_BADGES = [
  "🔒 Bank-grade encryption",
  "⚡ Real-time processing",
  "🤖 AI-powered insights",
  "📱 Mobile responsive",
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <div className="hero-badge">🚀 New: AI-Powered Credit Scoring</div>
          <h1 className="hero-title">Lend Smarter with <span>P2P Lender</span></h1>
          <p className="hero-subtitle">
            A modern peer-to-peer lending platform that connects borrowers and lenders,
            automates repayments, and gives you complete portfolio visibility with AI-powered insights.
          </p>
          <div className="hero-actions">
            <Link to="/register" className="btn btn-primary btn-lg">
              <span>🚀</span> Get Started Free
            </Link>
            <Link to="/login" className="btn btn-secondary btn-lg">
              <span>🔐</span> Sign In
            </Link>
          </div>

          <div className="hero-stats">
            {STATS.map((s) => (
              <div key={s.label} className="hero-stat animate-slide-up stagger-1">
                <div className="hero-stat-value">{s.num}</div>
                <div className="hero-stat-label">{s.label}</div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: "var(--sp-10)", display: "flex", justifyContent: "center", gap: "var(--sp-6)", flexWrap: "wrap", color: "var(--text-3)", fontSize: "var(--fs-xs)" }}>
            {TRUST_BADGES.map((b, i) => (
              <span key={i} className="badge badge-outline" style={{ padding: "var(--sp-1) var(--sp-3)" }}>{b}</span>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: "linear-gradient(180deg, var(--bg-1), var(--bg-0))" }}>
        <div className="container">
          <div style={{ textAlign: "center", marginBottom: "var(--sp-12)" }}>
            <h2 className="page-title" style={{ fontSize: "var(--fs-3xl)" }}>Why Choose <span>P2P Lender</span></h2>
            <p className="page-subtitle" style={{ margin: "0 auto" }}>Built for modern lending with transparency, automation, and intelligence at its core.</p>
          </div>

          <div className="feature-grid">
            {FEATURES.map((f, i) => (
              <div key={f.title} className="feature-card animate-slide-up" style={{ animationDelay: `${(i + 1) * 60}ms` }}>
                <div className={`feature-icon ${f.iconBg}`}>{f.icon}</div>
                <div className="feature-title">{f.title}</div>
                <div className="feature-desc">{f.body}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ background: "var(--bg-0)" }}>
        <div className="container">
          <div style={{ textAlign: "center", marginBottom: "var(--sp-12)" }}>
            <h2 className="page-title" style={{ fontSize: "var(--fs-3xl)" }}>How It Works</h2>
            <p className="page-subtitle" style={{ margin: "0 auto" }}>Three simple steps to start lending or borrowing.</p>
          </div>

          <div className="feature-grid">
            <div className="feature-card animate-slide-up stagger-1" style={{ position: "relative" }}>
              <div style={{ position: "absolute", top: "var(--sp-6)", right: "var(--sp-6)", width: 48, height: 48, borderRadius: "var(--r-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-xl)", fontWeight: "var(--fw-bold)" }}>1</div>
              <div className="feature-icon primary">👤</div>
              <div className="feature-title">Create Profile</div>
              <div className="feature-desc">Register as a borrower or lender. Complete your financial profile with income, expenses, and preferences.</div>
            </div>
            <div className="feature-card animate-slide-up stagger-2" style={{ position: "relative" }}>
              <div style={{ position: "absolute", top: "var(--sp-6)", right: "var(--sp-6)", width: 48, height: 48, borderRadius: "var(--r-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-xl)", fontWeight: "var(--fw-bold)" }}>2</div>
              <div className="feature-icon success">🤝</div>
              <div className="feature-title">Match & Approve</div>
              <div className="feature-desc">Borrowers apply with custom rates. Lenders browse AI-recommended loans. Admins review with risk analytics.</div>
            </div>
            <div className="feature-card animate-slide-up stagger-3" style={{ position: "relative" }}>
              <div style={{ position: "absolute", top: "var(--sp-6)", right: "var(--sp-6)", width: 48, height: 48, borderRadius: "var(--r-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-xl)", fontWeight: "var(--fw-bold)" }}>3</div>
              <div className="feature-icon warning">💸</div>
              <div className="feature-title">Earn & Repay</div>
              <div className="feature-desc">Automated EMI collection, real-time portfolio tracking, early payoff options, and AI chatbot assistance.</div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" style={{ background: "linear-gradient(180deg, var(--bg-1), var(--bg-0))" }}>
        <div className="container" style={{ maxWidth: 800, textAlign: "center" }}>
          <div className="card" style={{ padding: "var(--sp-12)", background: "linear-gradient(135deg, var(--bg-3), var(--bg-2))", border: "1px solid var(--color-border)", boxShadow: "var(--shadow-4), var(--shadow-glow)" }}>
            <div style={{ width: 64, height: 64, borderRadius: "var(--r-xl)", background: "linear-gradient(135deg, var(--brand-500), var(--brand-600))", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--fs-2xl)", margin: "0 auto var(--sp-6)", boxShadow: "var(--shadow-2), 0 0 32px var(--color-brand-glow)" }}>🚀</div>
            <h2 className="page-title" style={{ fontSize: "var(--fs-3xl)", marginBottom: "var(--sp-4)" }}>Ready to Transform Your Lending?</h2>
            <p className="page-subtitle" style={{ marginBottom: "var(--sp-8)", maxWidth: 500, margin: "0 auto var(--sp-8)" }}>
              Join thousands of lenders and borrowers who trust P2P Lender for transparent, automated, and intelligent peer-to-peer lending.
            </p>
            <div className="hero-actions">
              <Link to="/register" className="btn btn-primary btn-lg">
                <span>✨</span> Start Free Today
              </Link>
              <Link to="/login" className="btn btn-secondary btn-lg">
                <span>→</span> Explore Dashboard
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}