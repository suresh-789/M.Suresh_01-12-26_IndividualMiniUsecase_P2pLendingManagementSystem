import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import API from "../api.js";

const EMPTY = { firstName: "", lastName: "", email: "", role: "", password: "", confirm: "", terms: false };

export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password !== form.confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (!form.terms) {
      setError("You must agree to the Terms & Conditions and Privacy Policy.");
      return;
    }
    setSubmitting(true);
    try {
      const data = await API.register(form);
      localStorage.setItem("user", JSON.stringify(data.user));
      navigate(data.user.role === "admin" ? "/dashboard" : "/financial");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-container">
        <div className="auth-card animate-fade">
          <header className="auth-header">
            <div className="auth-icon">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
            <h1 className="auth-title">Create <span>Account</span></h1>
            <p className="auth-subtitle">Join as a lender or borrower to get started.</p>
          </header>

          {error && (
            <div className="alert alert-danger animate-slide-up" role="alert" style={{ marginBottom: "var(--sp-5)" }}>
              <div className="alert-icon">⚠️</div>
              <div className="alert-content">
                <div className="alert-title">Registration Failed</div>
                {error}
              </div>
            </div>
          )}

          <form onSubmit={onSubmit} className="auth-form">
            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="firstName" className="form-label">First Name</label>
                <div className="input-wrapper">
                  <svg className="input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                  <input
                    id="firstName"
                    name="firstName"
                    placeholder="Jane"
                    value={form.firstName}
                    onChange={onChange}
                    required
                    className="form-input"
                    autoComplete="given-name"
                  />
                </div>
              </div>
              <div className="form-field">
                <label htmlFor="lastName" className="form-label">Last Name</label>
                <div className="input-wrapper">
                  <svg className="input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                  <input
                    id="lastName"
                    name="lastName"
                    placeholder="Doe"
                    value={form.lastName}
                    onChange={onChange}
                    required
                    className="form-input"
                    autoComplete="family-name"
                  />
                </div>
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="email" className="form-label">Email Address</label>
              <div className="input-wrapper">
                <svg className="input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <polyline points="22,6 12,13 2,6" />
                </svg>
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={onChange}
                  required
                  className="form-input"
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="role" className="form-label">I want to</label>
              <div className="input-wrapper">
                <svg className="input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M12 1v6m0 6v6M1 12h6m6 0h6" />
                </svg>
                <select
                  id="role"
                  name="role"
                  value={form.role}
                  onChange={onChange}
                  required
                  className="form-input form-select"
                  autoComplete="off"
                >
                  <option value="" disabled>Select a role</option>
                  <option value="lender">Lend money — Earn returns</option>
                  <option value="borrower">Borrow money — Get funded</option>
                  <option value="admin">Admin — Manage platform</option>
                </select>
              </div>
            </div>

            <div className="form-grid">
              <div className="form-field">
                <label htmlFor="password" className="form-label">Password</label>
                <div className="input-wrapper">
                  <svg className="input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={onChange}
                    required
                    className="form-input"
                    autoComplete="new-password"
                    minLength={8}
                  />
                </div>
              </div>
              <div className="form-field">
                <label htmlFor="confirm" className="form-label">Confirm Password</label>
                <div className="input-wrapper">
                  <svg className="input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <input
                    id="confirm"
                    name="confirm"
                    type="password"
                    placeholder="••••••••"
                    value={form.confirm}
                    onChange={onChange}
                    required
                    className="form-input"
                    autoComplete="new-password"
                  />
                </div>
              </div>
            </div>

            <div className="form-field terms-field">
              <label className="checkbox-wrapper checkbox-terms">
                <input
                  type="checkbox"
                  name="terms"
                  checked={form.terms}
                  onChange={onChange}
                  required
                  className="checkbox-input"
                />
                <span className="checkbox-custom" aria-hidden="true"></span>
                <span>
                  I agree to the <a href="#" target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</a> and <a href="#" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.
                </span>
              </label>
            </div>

            <button type="submit" className="btn btn-primary btn-full auth-submit" disabled={submitting}>
              {submitting ? (
                <>
                  <svg className="btn-spinner" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                    <path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round" />
                  </svg>
                  Creating Account…
                </>
              ) : (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  Create Account
                </>
              )}
            </button>
          </form>

          <div className="auth-switch">
            <p>Already have an account? <Link to="/login">Sign in</Link></p>
          </div>
        </div>

        <div className="auth-footer-note">
          <p>By creating an account, you agree to our <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>.</p>
        </div>
      </div>
    </div>
  );
}