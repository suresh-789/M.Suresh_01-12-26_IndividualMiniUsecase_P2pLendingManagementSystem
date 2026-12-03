import { Link, useNavigate, useLocation } from "react-router-dom";

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = JSON.parse(localStorage.getItem("user") || "null");

  const logout = () => {
    localStorage.removeItem("user");
    navigate("/");
  };

  const navItems = user ? [
    { path: "/dashboard", label: "Dashboard", icon: "📊" },
    ...(user.role !== "admin" ? [{ path: "/financial", label: "Financial", icon: "💼" }] : []),
    ...(user.role === "admin" ? [
      { path: "/admin/applications", label: "Applications", icon: "📋" },
      { path: "/admin/repayments", label: "Repayments", icon: "💳" },
      { path: "/admin/users", label: "Users", icon: "👥" },
    ] : []),
    ...(user.role === "lender" ? [
      { path: "/lender", label: "Lender Dashboard", icon: "🏦" },
      { path: "/lender/portfolio", label: "Portfolio", icon: "📈" },
      { path: "/lender/repayments", label: "Repayments", icon: "💳" },
    ] : []),
    ...(user.role === "borrower" ? [
      { path: "/apply", label: "Apply", icon: "📝" },
      { path: "/my-applications", label: "My Loans", icon: "📂" },
      { path: "/borrower/repayments", label: "Repayments", icon: "💳" },
    ] : []),
  ] : [];

  return (
    <header className="header" role="banner">
      <Link to="/" className="logo" aria-label="P2P Lender Home">
        <span className="logo-icon">P2P</span>
        <span>P2P Lender</span>
      </Link>

      <nav className="nav" role="navigation" aria-label="Main navigation">
        <Link to="/" className={`nav-link ${location.pathname === "/" ? "active" : ""}`}>
          <span>🏠</span> Home
        </Link>
        {user && navItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={`nav-link ${location.pathname === item.path ? "active" : ""}`}
          >
            <span>{item.icon}</span> {item.label}
          </Link>
        ))}
        {user && (
          <>
            <div className="nav-divider" aria-hidden="true" />
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <div className="avatar" style={{ width: 36, height: 36, fontSize: "var(--text-sm)" }}>
                {user.firstName?.[0]?.toUpperCase() || "U"}
              </div>
              <span style={{ fontSize: "var(--text-sm)", fontWeight: "var(--font-medium)", color: "var(--color-text-secondary)" }}>
                {user.firstName} ({user.role})
              </span>
              <button
                onClick={logout}
                className="btn btn-ghost btn-sm"
                style={{ padding: "var(--space-2) var(--space-4)" }}
              >
                Logout
              </button>
            </div>
          </>
        )}
        {!user && (
          <>
            <Link to="/login" className="nav-link">Login</Link>
            <Link to="/register" className="btn btn-primary btn-sm">Get Started</Link>
          </>
        )}
      </nav>
    </header>
  );
}