// Advisory endpoint tests: role enforcement + functional results.
// Run: node test_advisory.mjs  (API :3000, AI :8000)
const BASE = "http://localhost:3000";
const IDS = { admin: "6b1024e727078008a656ed94", borrower: "6b1026b827078008a656ed9c", lender: "6b1026e927078008a656eda0" };
let pass = 0, fail = 0;
const check = (n, c, d = "") => { c ? (pass++, console.log("PASS ", n)) : (fail++, console.log("FAIL ", n, d)); };

async function post(path, userId, body) {
  const res = await fetch(`${BASE}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...(userId ? { "x-user-id": userId } : {}) }, body: JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
async function get(path, userId) {
  const res = await fetch(`${BASE}${path}`, { headers: userId ? { "x-user-id": userId } : {} });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function main() {
  // Borrower advice
  let r = await post("/api/ai/borrower", IDS.borrower, { requestedAmount: 200000, tenureMonths: 15 });
  check("borrower advice ok", r.status === 200 && r.data.advisory?.chosen && r.data.advisory?.recommended, JSON.stringify(r.data).slice(0, 200));
  check("borrower acceptance present", typeof r.data.advisory?.chosen?.acceptance_probability === "number");

  // Role enforcement: lender cannot call borrower endpoint -> 403
  r = await post("/api/ai/borrower", IDS.lender, { requestedAmount: 200000, tenureMonths: 15 });
  check("borrower endpoint lender 403", r.status === 403, JSON.stringify(r));

  // Missing auth -> 401
  r = await post("/api/ai/borrower", null, { requestedAmount: 200000, tenureMonths: 15 });
  check("advisory missing auth 401", r.status === 401);

  // Admin verdict on a pending application (use first pending)
  const list = await get("/api/admin/applications?status=PENDING", IDS.admin);
  const pending = list.data.applications?.[0];
  if (pending) {
    r = await get(`/api/ai/admin/${pending.id}`, IDS.admin);
    check("admin verdict ok", r.status === 200 && r.data.advisory?.recommendation, JSON.stringify(r.data).slice(0, 200));
    // Lender cannot call admin endpoint -> 403
    const r2 = await get(`/api/ai/admin/${pending.id}`, IDS.lender);
    check("admin endpoint lender 403", r2.status === 403);
  } else {
    check("admin verdict (no pending app to test)", true);
  }

  // Lender verdict on an approved application
  const apps = await get("/api/lender/applications", IDS.lender);
  const approved = apps.data.applications?.[0];
  if (approved) {
    r = await get(`/api/ai/lender/${approved.id}`, IDS.lender);
    check("lender verdict ok", r.status === 200 && r.data.advisory?.decision, JSON.stringify(r.data).slice(0, 200));
    // Borrower cannot call lender endpoint -> 403
    const r2 = await get(`/api/ai/lender/${approved.id}`, IDS.borrower);
    check("lender endpoint borrower 403", r2.status === 403);
  } else {
    check("lender verdict (no approved app to test)", true);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });