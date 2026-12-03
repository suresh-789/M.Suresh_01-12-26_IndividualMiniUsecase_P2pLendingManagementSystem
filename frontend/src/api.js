function currentUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

function authHeaders() {
  const user = currentUser();
  return user ? { "x-user-id": user.id } : {};
}

// Base URL from Vite env (VITE_API_URL) - empty string for same-origin (dev)
const BASE_URL = import.meta.env.VITE_API_URL || "";

function fullPath(path) {
  return `${BASE_URL}${path}`;
}

const API = {
  async post(path, body) {
    const res = await fetch(fullPath(path), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Request failed.");
    }
    return data;
  },
  async get(path) {
    const res = await fetch(fullPath(path), { headers: authHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Request failed.");
    }
    return data;
  },
  async del(path) {
    const res = await fetch(fullPath(path), { method: "DELETE", headers: authHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Request failed.");
    }
    return data;
  },
  async patch(path, body) {
    const res = await fetch(fullPath(path), {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Request failed.");
    }
    return data;
  },
  register(payload) {
    return this.post("/api/auth/register", payload);
  },
  login(payload) {
    return this.post("/api/auth/login", payload);
  },
  saveFinancial(payload) {
    return this.post("/api/financial", payload);
  },
  getFinancial(userId) {
    return this.get(`/api/financial/${userId}`);
  },
  getLoanConfig() {
    return this.get("/api/loans/config");
  },
  loanPreview(payload) {
    return this.post("/api/loans/preview", payload);
  },
  applyLoan(payload) {
    return this.post("/api/loans", payload);
  },
  myLoans() {
    return this.get("/api/loans/me");
  },
  loanDetail(id) {
    return this.get(`/api/loans/me/${id}`);
  },
  adminStats() {
    return this.get("/api/admin/stats");
  },
  adminApplications(params = {}) {
    const q = new URLSearchParams(params).toString();
    return this.get(`/api/admin/applications${q ? "?" + q : ""}`);
  },
  adminApplicationDetail(id) {
    return this.get(`/api/admin/applications/${id}`);
  },
  adminDecision(id, payload) {
    return this.post(`/api/admin/applications/${id}/decision`, payload);
  },
  lenderDashboard() {
    return this.get("/api/lender/dashboard");
  },
  lenderApplications() {
    return this.get("/api/lender/applications");
  },
  lenderApplicationDetail(id) {
    return this.get(`/api/lender/applications/${id}`);
  },
  lenderFunding(id) {
    return this.get(`/api/lender/applications/${id}/funding`);
  },
  lenderInvest(payload) {
    return this.post("/api/lender/investments", payload);
  },
  lenderInvestments() {
    return this.get("/api/lender/investments");
  },
  lenderInvestmentDetail(id) {
    return this.get(`/api/lender/investments/${id}`);
  },
  lenderPortfolio() {
    return this.get("/api/lender/portfolio");
  },
  lenderRecommendations() {
    return this.get("/api/lender/recommendations");
  },
  chatMessage(payload) {
    return this.post("/api/chat/message", payload);
  },
  chatConversations() {
    return this.get("/api/chat/conversations");
  },
  chatConversation(id) {
    return this.get(`/api/chat/conversations/${id}`);
  },
  chatDeleteConversation(id) {
    return this.del(`/api/chat/conversations/${id}`);
  },
  aiBorrowerAdvice(payload) {
    return this.post("/api/ai/borrower", payload);
  },
  aiLenderVerdict(id) {
    return this.get(`/api/ai/lender/${id}`);
  },
  aiAdminVerdict(id) {
    return this.get(`/api/ai/admin/${id}`);
  },
  lenderRepayments() {
    return this.get("/api/lender/repayments");
  },
  lenderRepaymentDetail(investmentId) {
    return this.get(`/api/lender/repayments/${investmentId}`);
  },
  borrowerRepayments() {
    return this.get("/api/borrower/repayments");
  },
  borrowerRepaymentDetail(loanId) {
    return this.get(`/api/borrower/repayments/${loanId}`);
  },
  borrowerPay(repaymentId, amount) {
    return this.post(`/api/borrower/repayments/${repaymentId}/pay`, { amount });
  },
  borrowerPayoffs() {
    return this.get("/api/borrower/payoffs");
  },
  borrowerCreatePayoff(payload) {
    return this.post("/api/borrower/payoffs", payload);
  },
  borrowerPayPayoff(requestId) {
    return this.post(`/api/borrower/payoffs/${requestId}/pay`, {});
  },
  lenderPayoffs() {
    return this.get("/api/lender/payoffs");
  },
  lenderDecidePayoff(requestId, payload) {
    return this.post(`/api/lender/payoffs/${requestId}/decision`, payload);
  },
  adminRepayments(params = {}) {
    const q = new URLSearchParams(params).toString();
    return this.get(`/api/admin/repayments${q ? "?" + q : ""}`);
  },
  adminRepaymentStats() {
    return this.get("/api/admin/repayments/stats");
  },
  adminRepaymentDetail(id) {
    return this.get(`/api/admin/repayments/${id}`);
  },
  adminUsers(params = {}) {
    const q = new URLSearchParams(params).toString();
    return this.get(`/api/admin/users${q ? "?" + q : ""}`);
  },
  adminUserDetail(id) {
    return this.get(`/api/admin/users/${id}`);
  },
  adminUpdateUserRole(id, role) {
    return this.patch(`/api/admin/users/${id}/role`, { role });
  },
  adminDeleteUser(id) {
    return this.del(`/api/admin/users/${id}`);
  },
};

export default API;