import { Routes, Route } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Financial from "./pages/Financial.jsx";
import ApplyLoan from "./pages/ApplyLoan.jsx";
import MyApplications from "./pages/MyApplications.jsx";
import AdminApplications from "./pages/AdminApplications.jsx";
import AdminUsers from "./pages/AdminUsers.jsx";
import LenderDashboard from "./pages/LenderDashboard.jsx";
import Portfolio from "./pages/Portfolio.jsx";
import BorrowerRepayments from "./pages/BorrowerRepayments.jsx";
import AdminRepayments from "./pages/AdminRepayments.jsx";
import LenderRepayments from "./pages/LenderRepayments.jsx";

export default function App() {
  return (
    <div className="app-layout">
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/financial" element={<Financial />} />
          <Route path="/apply" element={<ApplyLoan />} />
          <Route path="/my-applications" element={<MyApplications />} />
          <Route path="/admin/applications" element={<AdminApplications />} />
          <Route path="/admin/users" element={<AdminUsers />} />
          <Route path="/lender" element={<LenderDashboard />} />
          <Route path="/lender/portfolio" element={<Portfolio />} />
          <Route path="/borrower/repayments" element={<BorrowerRepayments />} />
          <Route path="/admin/repayments" element={<AdminRepayments />} />
          <Route path="/lender/repayments" element={<LenderRepayments />} />
        </Routes>
      </main>
      <footer className="footer">
        <div className="container">
          <p>&copy; 2026 P2P Lender. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}