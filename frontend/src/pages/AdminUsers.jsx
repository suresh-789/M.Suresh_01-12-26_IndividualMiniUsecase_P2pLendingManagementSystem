import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api.js";

const inr = (n) =>
  n == null ? "—" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const ROLES = ["lender", "borrower", "admin"];

const ROLE_CONFIG = {
  admin: { label: "Admin", color: "primary", icon: "👑" },
  lender: { label: "Lender", color: "success", icon: "🏦" },
  borrower: { label: "Borrower", color: "warning", icon: "👤" },
};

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
  PENDING: { label: "Not Started", color: "neutral" },
  ACTIVE: { label: "Repaying", color: "primary" },
  COMPLETED: { label: "Fully Repaid", color: "success" },
};

export default function AdminUsers() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  const [users, setUsers] = useState([]);
  const [role, setRole] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError("");
    const params = {};
    if (role !== "ALL") params.role = role;
    if (search) params.search = search;
    API.adminUsers(params)
      .then((d) => setUsers(d.users))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [role, search]);

  useEffect(() => {
    if (!user) { navigate("/login"); return; }
    if (user.role !== "admin") { navigate("/dashboard"); return; }
    load();
  }, [user, navigate, load]);

  if (!user || user.role !== "admin") return null;

  const changeRole = async (u, newRole) => {
    setError(""); setNotice("");
    setBusy(u.id);
    try {
      await API.adminUpdateUserRole(u.id, newRole);
      setNotice(`${u.firstName} ${u.lastName} is now a ${newRole}.`);
      load();
      if (detail?.user?.id === u.id) {
        const d = await API.adminUserDetail(u.id);
        setDetail(d);
      }
    } catch (e) { setError(e.message); }
    finally { setBusy(null); }
  };

  const removeUser = async (u) => {
    setError(""); setNotice("");
    setBusy(u.id);
    try {
      await API.adminDeleteUser(u.id);
      setNotice(`Deleted ${u.firstName} ${u.lastName}.`);
      setConfirmDelete(null);
      if (detail?.user?.id === u.id) setDetail(null);
      load();
    } catch (e) { setError(e.message); }
    finally { setBusy(null); }
  };

  const openDetail = async (u) => {
    setError(""); setDetailLoading(true); setDetail(null);
    try {
      const d = await API.adminUserDetail(u.id);
      setDetail(d);
    } catch (e) { setError(e.message); }
    finally { setDetailLoading(false); }
  };

  return (
    <main className="dash-wrap" role="main">
      <div className="page-header animate-fade">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "var(--space-6)", flexWrap: "wrap" }}>
          <div>
            <h1 className="page-title">User <span>Management</span></h1>
            <p className="page-subtitle">View, manage roles, and inspect user profiles with AI-powered insights.</p>
          </div>
        </div>
      </div>

      {error && <div className="alert alert-danger animate-slide-up" role="alert">{error}</div>}
      {notice && <div className="alert alert-success animate-slide-up" role="alert">{notice}</div>}

      <div className="panel animate-slide-up" style={{ marginBottom: "var(--space-6)" }}>
        <div style={{ display: "flex", gap: "var(--space-4)", flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="form-group" style={{ margin: 0, flex: 1, minWidth: 200 }}>
            <label className="form-label" htmlFor="role">Role Filter</label>
            <select id="role" className="form-select" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="ALL">All Roles</option>
              {ROLES.map((r) => {
                const cfg = ROLE_CONFIG[r];
                return <option key={r} value={r}>{cfg.icon} {cfg.label}</option>;
              })}
            </select>
          </div>
          <div className="form-group" style={{ margin: 0, flex: 1, minWidth: 280 }}>
            <label className="form-label" htmlFor="search">Search</label>
            <input id="search" className="form-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email or ID…" />
          </div>
          <button className="btn btn-secondary" onClick={load} disabled={loading} style={{ height: "fit-content" }}>
            {loading ? <span className="btn-loading" /> : "🔄 Refresh"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="panel skeleton" style={{ height: 400 }} />
      ) : users.length === 0 ? (
        <div className="card animate-slide-up" style={{ padding: "var(--space-12)", textAlign: "center" }}>
          <div style={{ width: 80, height: 80, borderRadius: "var(--radius-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--text-3xl)", margin: "0 auto var(--space-6)" }}>👥</div>
          <h2 style={{ fontSize: "var(--text-2xl)", marginBottom: "var(--space-3)" }}>No Users Found</h2>
          <p className="text-tertiary">No users match your current filters.</p>
        </div>
      ) : (
        <div className="table-container animate-slide-up">
          <table className="table">
            <thead>
              <tr>
                <th>User</th>
                <th>Email</th>
                <th>Role</th>
                <th>Joined</th>
                <th style={{ width: 180 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = u.id === user.id;
                const cfg = ROLE_CONFIG[u.role] || { label: u.role, color: "neutral", icon: "❓" };
                return (
                  <tr key={u.id}>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                        <div className="avatar" style={{ background: "linear-gradient(135deg, var(--color-brand), var(--color-brand-hover))" }}>
                          {u.firstName?.[0]?.toUpperCase() || u.lastName?.[0]?.toUpperCase() || "U"}
                        </div>
                        <div>
                          <div className="font-medium">{u.firstName} {u.lastName}{isSelf && <span className="badge badge-primary" style={{ marginLeft: "var(--space-2)", fontSize: "var(--text-xs)" }}>You</span>}</div>
                          <div className="text-muted text-xs mono">{u.id.slice(-8)}</div>
                        </div>
                      </div>
                    </td>
                    <td>{u.email}</td>
                    <td>
                      <span className={`badge badge-${cfg.color}`}>
                        {cfg.icon} {cfg.label}
                      </span>
                    </td>
                    <td>{new Date(u.createdAt).toLocaleDateString("en-IN")}</td>
                    <td>
                      <div style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap" }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => openDetail(u)}
                          disabled={detailLoading || busy === u.id}
                        >
                          👁️ View
                        </button>
                        {!isSelf && (
                          <>
                            <select
                              className="form-select"
                              value={u.role}
                              onChange={(e) => changeRole(u, e.target.value)}
                              disabled={busy === u.id}
                              style={{ width: "auto", minWidth: 140 }}
                            >
                              {ROLES.map((r) => {
                                const rcfg = ROLE_CONFIG[r];
                                return <option key={r} value={r}>{rcfg.icon} {rcfg.label}</option>;
                              })}
                            </select>
                            {confirmDelete === u.id ? (
                              <div style={{ display: "flex", gap: "var(--space-2)" }}>
                                <button className="btn btn-danger btn-sm" disabled={busy === u.id} onClick={() => removeUser(u)}>Confirm</button>
                                <button className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(null)}>Cancel</button>
                              </div>
                            ) : (
                              <button className="btn btn-ghost btn-sm" style={{ color: "var(--color-danger)" }} onClick={() => setConfirmDelete(u.id)}>
                                🗑️ Delete
                              </button>
                            )}
                          </>
                        )}
                        {isSelf && <span className="text-muted text-xs" style={{ alignSelf: "center" }}>—</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {detailLoading && (
        <div className="card animate-slide-up" style={{ marginTop: "var(--space-8)", padding: "var(--space-8)", textAlign: "center" }}>
          <div style={{ width: 48, height: 48, borderRadius: "var(--radius-full)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "var(--text-xl)", margin: "0 auto var(--space-4)" }}>🔄</div>
          <p className="text-secondary">Loading user details…</p>
        </div>
      )}

      {detail && (
        <div className="card animate-scale" style={{ marginTop: "var(--space-8)" }}>
          <div className="card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "var(--space-4)" }}>
            <div>
              <h3 className="panel-title" style={{ margin: 0, fontSize: "var(--text-xl)" }}>
                {detail.user.firstName} {detail.user.lastName} <span className={`badge badge-${ROLE_CONFIG[detail.user.role]?.color || "neutral"}`}>{ROLE_CONFIG[detail.user.role]?.icon} {ROLE_CONFIG[detail.user.role]?.label}</span>
              </h3>
              <p className="text-tertiary text-sm" style={{ marginTop: "var(--space-1)" }}>{detail.user.email} · Joined {new Date(detail.user.createdAt).toLocaleDateString("en-IN")}</p>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setDetail(null)}>Close</button>
          </div>

          <div className="card-body">
            <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "var(--space-6)" }}>
              {/* Financial Details */}
              <section style={{ padding: "var(--space-5)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)" }}>
                <h4 className="panel-title" style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                  <span style={{ width: 36, height: 36, borderRadius: "var(--radius-md)", background: "var(--color-success-subtle)", color: "var(--color-success)", display: "flex", alignItems: "center", justifyContent: "center" }}>💼</span>
                  Financial Details
                </h4>
                {detail.financial ? (
                  <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: "var(--space-3)" }}>
                    <div><div className="text-muted text-xs">Employment</div><div className="font-medium">{detail.financial.employmentType || "—"}{detail.financial.companyName ? ` · ${detail.financial.companyName}` : ""}</div></div>
                    <div><div className="text-muted text-xs">Work Experience</div><div className="font-medium">{detail.financial.workExperience != null ? `${detail.financial.workExperience} yrs` : "—"}</div></div>
                    <div><div className="text-muted text-xs">Monthly Income</div><div className="font-bold">{inr(detail.financial.monthlyIncome)}</div></div>
                    <div><div className="text-muted text-xs">Other Income</div><div className="font-medium">{inr(detail.financial.otherIncome)}</div></div>
                    <div><div className="text-muted text-xs">Monthly Expenses</div><div className="font-medium">{inr(detail.financial.monthlyExpenses)}</div></div>
                    <div><div className="text-muted text-xs">Existing Loans</div><div className="font-medium">{inr(detail.financial.existingLoans)}</div></div>
                    <div><div className="text-muted text-xs">Existing EMI</div><div className="font-medium">{inr(detail.financial.existingEmi)}</div></div>
                    <div><div className="text-muted text-xs">KYC Status</div><div className="font-medium capitalize">{detail.financial.kycStatus || "—"}</div></div>
                    <div style={{ gridColumn: "1 / -1" }}><div className="text-muted text-xs">PAN</div><div className="font-mono font-medium">{detail.financial.panNumber || "—"}</div></div>
                    <div><div className="text-muted text-xs">Bank</div><div className="font-medium">{detail.financial.bankName || "—"}</div></div>
                    <div><div className="text-muted text-xs">Account</div><div className="font-mono font-medium">{detail.financial.accountNumber || "—"}</div></div>
                    <div><div className="text-muted text-xs">IFSC</div><div className="font-mono font-medium">{detail.financial.ifsc || "—"}</div></div>
                  </div>
                ) : (
                  <div className="alert alert-info">
                    <div className="alert-icon">ℹ️</div>
                    <div className="alert-content">
                      <div className="alert-title">No Financial Profile</div>
                      This user has not completed their financial profile.
                    </div>
                  </div>
                )}
              </section>

              {/* Role-specific Status */}
              <section style={{ padding: "var(--space-5)", background: "var(--color-bg-secondary)", borderRadius: "var(--radius-lg)", border: "1px solid var(--color-border)" }}>
                <h4 className="panel-title" style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                  <span style={{ width: 36, height: 36, borderRadius: "var(--radius-md)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {detail.roleData?.kind === "borrower" ? "👤" : detail.roleData?.kind === "lender" ? "🏦" : "👑"}
                  </span>
                  {detail.roleData?.kind === "borrower" && "Borrower Status"}
                  {detail.roleData?.kind === "lender" && "Lender Status"}
                  {detail.roleData?.kind === "admin" && "Admin"}
                </h4>

                {detail.roleData?.kind === "borrower" && (
                  <>
                    <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)", marginBottom: "var(--space-4)" }}>
                      <div style={{ padding: "var(--space-4)", background: "var(--color-bg-tertiary)", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                        <div className="text-muted text-xs">Total Applications</div>
                        <div className="font-extrabold text-2xl">{detail.roleData.loanCount}</div>
                      </div>
                      <div style={{ padding: "var(--space-4)", background: "var(--color-bg-tertiary)", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                        <div className="text-muted text-xs">Approved</div>
                        <div className="font-extrabold text-2xl" style={{ color: "var(--color-success)" }}>{detail.roleData.approvedCount}</div>
                      </div>
                      {detail.roleData.affordability && (
                        <>
                          <div style={{ padding: "var(--space-4)", background: "var(--color-bg-tertiary)", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                            <div className="text-muted text-xs">DTI Ratio</div>
                            <div className="font-extrabold text-2xl" style={{ color: detail.roleData.affordability.dti <= 35 ? "var(--color-success)" : "var(--color-warning)" }}>{detail.roleData.affordability.dti}%</div>
                          </div>
                          <div style={{ padding: "var(--space-4)", background: "var(--color-bg-tertiary)", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                            <div className="text-muted text-xs">Remaining Money</div>
                            <div className="font-extrabold text-2xl" style={{ color: detail.roleData.affordability.remaining >= 0 ? "var(--color-success)" : "var(--color-danger)" }}>{inr(detail.roleData.affordability.remaining)}</div>
                          </div>
                        </>
                      )}
                    </div>

                    {detail.roleData.loans.length > 0 && (
                      <div className="table-container">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Loan ID</th>
                              <th>Amount</th>
                              <th>Rate</th>
                              <th>EMI</th>
                              <th>Admin</th>
                              <th>Lender</th>
                              <th>Repayment</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detail.roleData.loans.map((l) => {
                              const scfg = STATUS_CONFIG[l.status] || { label: l.status, color: "neutral", icon: "❓" };
                              const fcfg = FUNDING_CONFIG[l.fundingStatus] || { label: l.fundingStatus, color: "neutral", icon: "❓" };
                              const rcfg = REPAYMENT_CONFIG[l.repaymentStatus] || { label: l.repaymentStatus, color: "neutral" };
                              return (
                                <tr key={l.id}>
                                  <td className="mono">{l.id.slice(-8)}</td>
                                  <td>{inr(l.requestedAmount)}</td>
                                  <td><span className="badge badge-primary">{l.interestRate}%</span></td>
                                  <td>{inr(l.monthlyEMI)}</td>
                                  <td><span className={`badge badge-${scfg.color}`}>{scfg.icon} {scfg.label}</span></td>
                                  <td><span className={`badge badge-${fcfg.color}`}>{fcfg.label}{l.fundingStatus === "PARTIALLY_FUNDED" && ` (${l.fundingPercent}%)`}</span></td>
                                  <td><span className={`badge badge-${rcfg.color}`}>{rcfg.icon} {rcfg.label}</span></td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}

                {detail.roleData?.kind === "lender" && (
                  <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "var(--space-3)" }}>
                    <div style={{ padding: "var(--space-4)", background: "var(--color-bg-tertiary)", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                      <div className="text-muted text-xs">Total Investments</div>
                      <div className="font-extrabold text-2xl">{detail.roleData.investmentCount}</div>
                    </div>
                    <div style={{ padding: "var(--space-4)", background: "var(--color-bg-tertiary)", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                      <div className="text-muted text-xs">Active</div>
                      <div className="font-extrabold text-2xl" style={{ color: "var(--color-primary)" }}>{detail.roleData.activeInvestments}</div>
                    </div>
                    <div style={{ padding: "var(--space-4)", background: "var(--color-bg-tertiary)", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                      <div className="text-muted text-xs">Completed</div>
                      <div className="font-extrabold text-2xl" style={{ color: "var(--color-success)" }}>{detail.roleData.completedInvestments}</div>
                    </div>
                    <div style={{ padding: "var(--space-4)", background: "var(--color-bg-tertiary)", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                      <div className="text-muted text-xs">Total Invested</div>
                      <div className="font-extrabold text-2xl">{inr(detail.roleData.totalInvested)}</div>
                    </div>
                    <div style={{ padding: "var(--space-4)", background: "var(--color-bg-tertiary)", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                      <div className="text-muted text-xs">Available Budget</div>
                      <div className="font-bold">{inr(detail.roleData.availableBudget)}</div>
                    </div>
                    <div style={{ padding: "var(--space-4)", background: "var(--color-bg-tertiary)", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                      <div className="text-muted text-xs">Remaining Budget</div>
                      <div className="font-bold">{inr(detail.roleData.remainingBudget)}</div>
                    </div>
                  </div>
                )}

                {detail.roleData?.kind === "admin" && (
                  <div className="alert alert-info">
                    <div className="alert-icon">ℹ️</div>
                    <div className="alert-content">
                      <div className="alert-title">Administrator Account</div>
                      This user has administrative privileges.
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* AI Insight */}
            {detail.ai && (
              <section className="card" style={{ marginTop: "var(--space-6)", border: "2px solid var(--color-brand)", background: "linear-gradient(135deg, var(--color-brand-subtle), transparent)" }}>
                <div className="card-header" style={{ borderBottom: "1px solid var(--color-brand)" }}>
                  <h4 className="panel-title" style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                    <span style={{ width: 36, height: 36, borderRadius: "var(--radius-md)", background: "var(--color-brand-subtle)", color: "var(--color-brand)", display: "flex", alignItems: "center", justifyContent: "center" }}>🤖</span>
                    AI Insight
                  </h4>
                </div>
                <div className="card-body">
                  {detail.ai.acceptance_probability != null && (
                    <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap", marginBottom: "var(--space-4)" }}>
                      <span className="badge badge-success" style={{ fontSize: "var(--text-base)", padding: "var(--space-2) var(--space-4)" }}>
                        Acceptance ~{detail.ai.acceptance_probability}% ({detail.ai.acceptance_label})
                      </span>
                      {detail.ai.default_probability != null && (
                        <span className="badge badge-warning" style={{ fontSize: "var(--text-sm)" }}>
                          Default Risk: {(detail.ai.default_probability * 100).toFixed(1)}%
                        </span>
                      )}
                      {detail.ai.dti_ratio != null && (
                        <span className="badge badge-primary" style={{ fontSize: "var(--text-sm)" }}>
                          DTI: {detail.ai.dti_ratio}%
                        </span>
                      )}
                    </div>
                  )}
                  {detail.ai.summary && (
                    <p style={{ color: "var(--color-brand)", fontStyle: "italic", fontSize: "var(--text-base)", marginBottom: "var(--space-3)" }}>
                      <strong>AI:</strong> {detail.ai.summary}
                    </p>
                  )}
                  {detail.ai.rationale && <p style={{ color: "var(--color-text-secondary)", marginBottom: "var(--space-3)" }}>{detail.ai.rationale}</p>}
                  {detail.ai.disclaimer && <p className="form-hint" style={{ margin: 0 }}>{detail.ai.disclaimer}</p>}
                </div>
              </section>
            )}
            <p className="form-hint" style={{ marginTop: "var(--space-4)" }}>{detail.aiNote}</p>
          </div>
        </div>
      )}
    </main>
  );
}