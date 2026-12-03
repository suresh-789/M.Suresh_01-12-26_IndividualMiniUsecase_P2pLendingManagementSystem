import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api.js";

const BANK_FIELDS = [
  { name: "bankName", label: "Bank Name", type: "text", required: true, icon: "🏦", placeholder: "e.g., HDFC Bank" },
  { name: "accountNumber", label: "Account Number", type: "text", required: true, icon: "🔢", placeholder: "e.g., 1234567890" },
  { name: "ifsc", label: "IFSC Code", type: "text", required: true, icon: "🏛️", placeholder: "e.g., HDFC0001234" },
];

const EMPLOYMENT_OPTIONS = [
  { value: "salaried", label: "Salaried" },
  { value: "self-employed", label: "Self-Employed" },
  { value: "business", label: "Business Owner" },
];

const BORROWER_SECTIONS = [
  {
    id: "employment-income",
    title: "Employment & Income",
    subtitle: "Your employment details help us assess your income stability.",
    icon: "💼",
    fields: [
      { name: "employmentType", label: "Employment Type", type: "select", options: EMPLOYMENT_OPTIONS, required: true },
      { name: "companyName", label: "Company / Business Name", type: "text", required: true, placeholder: "e.g., Acme Corporation" },
      { name: "monthlyIncome", label: "Monthly Income (₹)", type: "number", required: true, placeholder: "e.g., 75000" },
      { name: "workExperience", label: "Work Experience (years)", type: "number", required: false, placeholder: "e.g., 5" },
      { name: "otherIncome", label: "Other Income (₹)", type: "number", required: false, placeholder: "e.g., 5000" },
    ],
  },
  {
    id: "financial-info",
    title: "Financial Information",
    subtitle: "Your monthly obligations help us calculate affordability.",
    icon: "📊",
    fields: [
      { name: "monthlyExpenses", label: "Monthly Expenses (₹)", type: "number", required: false, placeholder: "e.g., 25000" },
      { name: "existingLoans", label: "Existing Loans (₹)", type: "number", required: false, placeholder: "e.g., 500000" },
      { name: "existingEmi", label: "Existing EMI Obligations (₹)", type: "number", required: false, placeholder: "e.g., 15000" },
    ],
  },
  {
    id: "bank-details",
    title: "Bank Details",
    subtitle: "Your bank account will be used for loan disbursement and EMI collection. All data is encrypted and stored securely.",
    icon: "🏦",
    fields: BANK_FIELDS,
  },
];

const LENDER_SECTIONS = [
  {
    id: "financial-info",
    title: "Financial Information",
    subtitle: "Your financial background helps us understand your investment profile.",
    icon: "💼",
    fields: [
      { name: "occupation", label: "Occupation", type: "text", required: true, placeholder: "e.g., Software Engineer" },
      { name: "monthlyIncome", label: "Monthly Income (₹, optional)", type: "number", required: false, placeholder: "e.g., 150000" },
      { name: "investmentExperience", label: "Investment Experience", type: "text", required: false, placeholder: "e.g., 3 years in mutual funds" },
      { name: "availableBudget", label: "Available Investment Budget (₹)", type: "number", required: true, placeholder: "e.g., 500000" },
    ],
  },
  {
    id: "investment-preferences",
    title: "Investment Preferences",
    subtitle: "Set your preferences to get AI-powered loan recommendations.",
    icon: "🎯",
    fields: [
      { name: "minInvestment", label: "Minimum Investment Amount (₹)", type: "number", required: false, placeholder: "e.g., 10000" },
      { name: "maxInvestment", label: "Maximum Investment Amount (₹)", type: "number", required: false, placeholder: "e.g., 100000" },
      { name: "preferredDuration", label: "Preferred Loan Duration (months)", type: "number", required: false, placeholder: "e.g., 24" },
      { name: "riskLevel", label: "Preferred Risk Level", type: "select", options: [
        { value: "low", label: "Low (Conservative)" },
        { value: "medium", label: "Medium (Balanced)" },
        { value: "high", label: "High (Aggressive)" },
      ], required: false },
      { name: "expectedReturn", label: "Expected Return Preference", type: "text", required: false, placeholder: "e.g., 12-15% annually" },
    ],
  },
  {
    id: "bank-details",
    title: "Bank Details",
    subtitle: "Your bank account will be used for receiving repayments. All data is encrypted and stored securely.",
    icon: "🏦",
    fields: BANK_FIELDS,
  },
];

export default function Financial() {
  const navigate = useNavigate();
  const [user] = useState(() => JSON.parse(localStorage.getItem("user") || "null"));
  const [form, setForm] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [touched, setTouched] = useState({});

  useEffect(() => {
    if (!user) {
      navigate("/login");
      return;
    }
    if (user.role === "admin") {
      navigate("/dashboard");
      return;
    }
    fetch(`/api/financial/${user.id}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.financial) setForm(d.financial);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user, navigate]);

  if (!user || user.role === "admin") return null;

  const sections = user.role === "lender" ? LENDER_SECTIONS : BORROWER_SECTIONS;
  const roleLabel = user.role.charAt(0).toUpperCase() + user.role.slice(1);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm({ ...form, [name]: value });
  };

  const onBlur = (e) => {
    setTouched({ ...touched, [e.target.name]: true });
  };

  const hasError = (name) => {
    const field = sections.flatMap(s => s.fields).find(f => f.name === name);
    if (!field?.required) return false;
    const value = form[name];
    return touched[name] && (value === "" || value === undefined || value === null);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");

    // Validate required fields
    const requiredFields = sections.flatMap(s => s.fields.filter(f => f.required).map(f => f.name));
    const missing = requiredFields.filter(name => !form[name] || form[name] === "");
    if (missing.length > 0) {
      const newTouched = {};
      missing.forEach(name => { newTouched[name] = true; });
      setTouched(newTouched);
      setError("Please fill in all required fields.");
      return;
    }

    setSubmitting(true);
    try {
      await API.saveFinancial({ userId: user.id, role: user.role, ...form });
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="financial-page">
        <div className="financial-loading">
          <div className="loading-spinner" aria-hidden="true"></div>
          <p>Loading your financial profile…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="financial-page">
      <div className="financial-container">
        {/* Page Header */}
        <header className="financial-header animate-fade">
          <div className="header-content">
            <div className="header-icon">
              <span aria-hidden="true">{user.role === "lender" ? "💼" : "👤"}</span>
            </div>
            <div className="header-text">
              <h1 className="page-title">{roleLabel} Financial Details</h1>
              <p className="page-subtitle">Provide your financial and bank information to complete your {user.role} profile.</p>
            </div>
          </div>
          <div className="progress-indicator" role="progressbar" aria-label="Onboarding progress" aria-valuenow={1} aria-valuemin={1} aria-valuemax={3}>
            <div className="progress-steps">
              <div className="progress-step completed" data-step="1">
                <span className="step-number">1</span>
                <span className="step-label">Profile</span>
              </div>
              <div className="progress-step active" data-step="2">
                <span className="step-number">2</span>
                <span className="step-label">Financials</span>
              </div>
              <div className="progress-step" data-step="3">
                <span className="step-number">3</span>
                <span className="step-label">Dashboard</span>
              </div>
            </div>
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: "50%" }}></div>
            </div>
          </div>
        </header>

        {error && (
          <div className="alert alert-danger animate-slide-up" role="alert" style={{ marginBottom: "var(--sp-6)" }}>
            <div className="alert-icon">⚠️</div>
            <div className="alert-content">
              <div className="alert-title">Validation Error</div>
              {error}
            </div>
          </div>
        )}

        <form onSubmit={onSubmit} className="financial-form">
          {sections.map((section) => (
            <section key={section.id} className="financial-section card animate-slide-up" style={{ animationDelay: `${sections.indexOf(section) * 80}ms` }}>
              <header className="section-header">
                <div className="section-icon">
                  <span aria-hidden="true">{section.icon}</span>
                </div>
                <div className="section-title-block">
                  <h2 className="section-title">{section.title}</h2>
                  <p className="section-subtitle">{section.subtitle}</p>
                </div>
              </header>

              <div className="section-fields">
                {section.fields.map((field) => {
                  const error = hasError(field.name);
                  return (
                    <div key={field.name} className="form-field">
                      <label htmlFor={field.name} className="form-label">
                        {field.label}
                        {field.required && <span className="required" aria-hidden="true">*</span>}
                      </label>
                      <div className="input-wrapper">
                        {field.icon && <span className="input-icon" aria-hidden="true">{field.icon}</span>}
                        {field.type === "select" ? (
                          <select
                            id={field.name}
                            name={field.name}
                            value={form[field.name] || ""}
                            onChange={onChange}
                            onBlur={onBlur}
                            required={field.required}
                            className={`form-input form-select ${error ? "input-error" : ""}`}
                            aria-invalid={error}
                            aria-describedby={error ? `${field.name}-error` : undefined}
                          >
                            <option value="">Select {field.label}</option>
                            {field.options.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            id={field.name}
                            name={field.name}
                            type={field.type === "number" ? "number" : "text"}
                            value={form[field.name] || ""}
                            onChange={onChange}
                            onBlur={onBlur}
                            required={field.required}
                            placeholder={field.placeholder}
                            className={`form-input ${error ? "input-error" : ""}`}
                            aria-invalid={error}
                            aria-describedby={error ? `${field.name}-error` : undefined}
                            inputMode={field.type === "number" ? "numeric" : "text"}
                          />
                        )}
                      </div>
                      {error && (
                        <div id={`${field.name}-error`} className="form-error" role="alert">
                          {field.label} is required.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {section.id === "bank-details" && (
                <div className="security-notice">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span>Your bank details are encrypted at rest and transmitted securely. We never share this information with third parties.</span>
                </div>
              )}
            </section>
          ))}

          {/* Form Actions */}
          <div className="form-actions animate-slide-up">
            <button type="button" className="btn btn-secondary" onClick={() => navigate("/dashboard")}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              Back
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? (
                <>
                  <svg className="btn-spinner" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" strokeOpacity="0.25" />
                    <path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round" />
                  </svg>
                  Saving…
                </>
              ) : (
                <>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                    <polyline points="17 21 17 13 7 13 7 21" />
                    <polyline points="7 3 7 8 15 8" />
                  </svg>
                  Save & Continue
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}