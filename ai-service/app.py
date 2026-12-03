"""FastAPI app for the AI service.

Endpoints:
    GET  /health
    POST /recommendations            -> body: {lender_profile, available_loans}
    GET  /recommendations/lender/{lender_id}
        Convenience GET. The AI service has NO database access, so the caller
        (the authenticated Node backend) supplies the assembled data via query
        parameters is NOT supported; instead this GET returns 422 explaining that
        recommendations require a POST with lender_profile + available_loans.
        The Node backend authenticates the lender and never trusts a client id.

Run:
    uvicorn app:app --host 0.0.0.0 --port 8000
"""

import os
import sys

from fastapi import FastAPI, HTTPException, Header
from pydantic import BaseModel

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from src.recommendation.engine import recommend_loans_for_lender
from src.chat.service import answer as chat_answer
from src.advisory.service import advise as advisory_advise

app = FastAPI(title="P2P Lender AI Service", version="1.0")

# Optional shared-secret protection. When AI_SERVICE_TOKEN is set, every request
# must present the same value in the X-AI-Token header. This restricts the service
# to backend-to-AI communication. Bind to 127.0.0.1 so it is not publicly exposed.
AI_SERVICE_TOKEN = os.environ.get("AI_SERVICE_TOKEN")


def require_token(x_ai_token: str = Header(default=None)):
    if AI_SERVICE_TOKEN:
        if not x_ai_token or x_ai_token != AI_SERVICE_TOKEN:
            raise HTTPException(status_code=401, detail="Invalid or missing AI service token.")


class RecommendationRequest(BaseModel):
    lender_profile: dict = {}
    available_loans: list = []


class ChatRequest(BaseModel):
    role: str
    message: str
    context: dict = {}
    history: list = []


class AdvisoryRequest(BaseModel):
    kind: str
    data: dict = {}


@app.get("/health")
def health():
    return {"ok": True, "service": "ai-service", "token_protected": bool(AI_SERVICE_TOKEN)}


@app.post("/recommendations")
def recommendations(req: RecommendationRequest, x_ai_token: str = Header(default=None)):
    require_token(x_ai_token)
    result = recommend_loans_for_lender(req.lender_profile, req.available_loans)
    return {
        "ok": True,
        "count": len(result),
        "recommendations": result,
        "weights": {
            "budget": 0.25,
            "range": 0.20,
            "tenure": 0.15,
            "risk": 0.25,
            "return": 0.15,
        },
        "disclaimer": "AI recommendations based on preference similarity. Not a guarantee of returns or safety. "
        "The match score is not a default probability.",
    }


@app.get("/recommendations/lender/{lender_id}")
def recommendations_by_id(lender_id: str):
    raise HTTPException(
        status_code=422,
        detail="This AI service has no database access. The authenticated Node backend must POST "
        "{lender_profile, available_loans} to /recommendations. lender_id is resolved server-side "
        "from the authenticated session, never from the client.",
    )


@app.post("/chat")
def chat(req: ChatRequest, x_ai_token: str = Header(default=None)):
    require_token(x_ai_token)
    if req.role not in ("borrower", "lender", "admin"):
        raise HTTPException(status_code=400, detail="Invalid role.")
    if not req.message or not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")
    result = chat_answer(req.role, req.message, req.context, req.history)
    return {"ok": True, **result}


@app.post("/advisory")
def advisory(req: AdvisoryRequest, x_ai_token: str = Header(default=None)):
    require_token(x_ai_token)
    if req.kind not in ("borrower", "lender", "admin", "lender_overview"):
        raise HTTPException(status_code=400, detail="Invalid advisory kind.")
    try:
        result = advisory_advise(req.kind, req.data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"ok": True, "kind": req.kind, "advisory": result}