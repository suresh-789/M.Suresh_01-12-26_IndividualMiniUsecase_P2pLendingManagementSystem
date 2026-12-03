// Thin client for the Python AI service (FastAPI).
// The AI service URL is configurable via AI_SERVICE_URL (default http://127.0.0.1:8000).
// When AI_SERVICE_TOKEN is set it is sent as X-AI-Token so only the backend can call the AI service.
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";
const AI_SERVICE_TOKEN = process.env.AI_SERVICE_TOKEN || "";

function aiHeaders() {
  const h = { "Content-Type": "application/json" };
  if (AI_SERVICE_TOKEN) h["X-AI-Token"] = AI_SERVICE_TOKEN;
  return h;
}

export async function requestRecommendations(payload) {
  const res = await fetch(`${AI_SERVICE_URL}/recommendations`, {
    method: "POST",
    headers: aiHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data?.detail || data?.error || "AI service request failed.");
  }
  return data;
}

export async function health() {
  const res = await fetch(`${AI_SERVICE_URL}/health`, { headers: aiHeaders() });
  return res.json().catch(() => ({ ok: false }));
}

export async function requestChat(payload) {
  const res = await fetch(`${AI_SERVICE_URL}/chat`, {
    method: "POST",
    headers: aiHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data?.detail || data?.error || "AI chat service request failed.");
  }
  return data;
}

export async function requestAdvisory(payload) {
  const res = await fetch(`${AI_SERVICE_URL}/advisory`, {
    method: "POST",
    headers: aiHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data?.detail || data?.error || "AI advisory service request failed.");
  }
  return data;
}