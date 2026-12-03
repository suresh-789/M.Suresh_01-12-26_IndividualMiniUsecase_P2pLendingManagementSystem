# P2P Lending — Synthetic AI Datasets

All datasets in this directory are **100% synthetic**, created for training and
evaluating machine-learning models in the P2P Lending System. They contain **no
real personal or banking information**, no real account numbers, and no credentials.

> Synthetic-model predictions do **not** represent real-world credit risk.

## Directory layout

```
ai-service/
├── datasets/                 # generated CSV files
│   ├── borrowers.csv
│   ├── loan_applications.csv
│   ├── repayments.csv
│   └── transactions.csv
├── data_generation/
│   └── generate_data.py      # generator script (run this)
├── notebooks/                # for experiments
├── models/                   # trained model artifacts
├── evaluation/
│   └── plots/                # generated visualizations (PNG)
└── requirements.txt
```

## Datasets

### borrowers.csv — 20,000 rows
| Column | Description |
|--------|-------------|
| borrower_id | Unique synthetic ID (B000000…) |
| age | 21–64 |
| employment_type | salaried / self-employed / business / student / unemployed |
| work_experience | Years (0 for students) |
| monthly_income | ₹5,000–₹500,000 |
| other_income | ₹0–₹60,000 |
| monthly_expenses | ₹ (25%–95% of income) |
| existing_loans | Count 0–4 |
| existing_emi | ₹ existing monthly obligations |
| savings | ₹ |
| credit_history_length | Years |
| is_synthetic | Always True |

### loan_applications.csv — 20,000 rows
| Column | Description |
|--------|-------------|
| loan_id | Unique (L000000…) |
| borrower_id | FK → borrowers |
| requested_amount | ₹10,000–₹5,000,000 |
| interest_rate | % per annum (5–20) |
| tenure_months | 6/12/18/24/36/48/60 |
| monthly_emi | Reducing-balance EMI |
| total_interest | total_repayment − principal |
| total_repayment | EMI × tenure |
| loan_to_income_ratio | requested / total income |
| debt_to_income_ratio | (existing EMI + new EMI) / total income |
| application_status | APPROVED / REJECTED |
| defaulted | **Target**: 0/1 |
| is_synthetic | Always True |

### repayments.csv — ~451k rows
Installment-level records: repayment_id, loan_id (FK), borrower_id, installment_number,
due_date, paid_date (null when missed), emi_amount, paid_amount, days_late,
repayment_status (PAID / LATE / PARTIAL / MISSED), is_synthetic.

### transactions.csv — 30,000 rows
transaction_id, borrower_id (FK), transaction_type, amount, transaction_date,
transaction_frequency, transaction_status, is_anomaly (0/1), is_synthetic.

## Generation process

Run from the `ai-service` directory:

```bash
pip install -r requirements.txt
python data_generation/generate_data.py
```

The script uses a fixed seed (`SEED = 42`) for reproducibility, writes the four CSVs
to `datasets/`, prints a validation report, and saves plots to `evaluation/plots/`.

## Label-generation methodology (no leakage)

`defaulted` is generated from a documented logistic model using only information
available at application time:

```
logit = -5.0
      + 1.6 * clip(debt_to_income_ratio, 0, 3)
      + 0.7 * clip(loan_to_income_ratio, 0, 10)
      + 0.6 * (existing_loans >= 3)
      - 0.7 * (employment_type == salaried)
      - 0.4 * (employment_type == business)
      + 0.6 * (employment_type == unemployed)
      - 0.8 * log1p(monthly_income) / 10
      + N(0, 0.5)          # noise
defaulted = Bernoulli(sigmoid(logit))
```

Labels are **not** randomized independently. Repayment behaviour is then generated
consistently with the default label (defaulted borrowers are more likely to make
partial/missed payments and stop paying earlier). No post-outcome fields (e.g.
`days_late`, `paid_amount`) are used to compute the label.

## Validation results (latest run)

```
Borrowers: 20000 rows, duplicates=0, nulls=0
Applications: 20000 rows, duplicates=0, nulls=0
Repayments: 451092 rows, duplicates=0, nulls=29433 (missed paid_date, expected)
Transactions: 30000 rows, duplicates=0, nulls=0
Orphan application borrower_ids: 0
Orphan repayment loan_ids: 0
Non-positive amounts: 0
Max EMI recompute diff: 0.0050 (rounding)
Default class distribution: {0: 16915, 1: 3085}  (~15.4% default)
Anomaly distribution: {0: 29099, 1: 901}  (~3% anomalies)
```

## Visualizations (`evaluation/plots/`)

- income_distribution.png
- loan_amount_distribution.png
- dti_distribution.png
- employment_type_distribution.png
- default_class_distribution.png
- repayment_delay_distribution.png
- transaction_anomaly_distribution.png

## Using the data for ML

```python
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier

apps = pd.read_csv("datasets/loan_applications.csv")
borrowers = pd.read_csv("datasets/borrowers.csv")
df = apps.merge(borrowers, on="borrower_id", how="left")

feature_cols = [
    "requested_amount", "interest_rate", "tenure_months",
    "loan_to_income_ratio", "debt_to_income_ratio",
    "monthly_income", "existing_emi", "existing_loans",
]
X = df[feature_cols]
y = df["defaulted"]
X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
clf = RandomForestClassifier(random_state=42).fit(X_tr, y_tr)
print(clf.score(X_te, y_te))
```

## Assumptions & restrictions

- All values are synthetic and for demonstration only.
- Financial ranges are plausible but not calibrated to any real population.
- No real PII, bank accounts, or credentials are generated.
- Synthetic predictions must not be treated as real credit-risk assessments.
---

# Loan Affordability Prediction Model (Step 8.2)

## Objective
Advisory model that estimates the **maximum affordable loan amount** for a borrower
based on application-time financial information. It does **not** approve or reject
loans and does not represent real-world credit risk.

## Structure
```
ai-service/
+-- src/affordability/
�   +-- rules.py          # EMI math + transparent rule-based target & recommendation
�   +-- preprocessing.py  # numeric scaling + one-hot encoding pipeline
�   +-- evaluation.py     # metrics + plots
�   +-- train.py          # train & persist artifacts
�   +-- predict.py        # load artifacts + advise()
+-- models/               # affordability_model.joblib, affordability_config.json
+-- evaluation/           # affordability_metrics.json, plots/
+-- notebooks/loan_affordability.ipynb
```

## Features (available at application time)
monthly_income, other_income, monthly_expenses, existing_emi, existing_loans,
work_experience, employment_type, interest_rate, tenure_months.
Excluded: ids, application_status, defaulted, repayment/future fields, age.

## Target generation (synthetic, rule-based)
```
total_income      = monthly_income + other_income
max_debt          = total_income * 0.35            (configurable MAX_DTI)
available_emi     = max(max_debt - existing_emi, 0)
affordable_principal = EMI * ((1+R)^N - 1) / (R * (1+R)^N)   (R = annual/12/100)
```
Expenses are **not** in the DTI numerator; they are used for disposable income.
This target is rule-generated synthetic data, not observed affordability.

## Models & results (test set, seed 42)
| Model | MAE | RMSE | R2 | CV R2 |
|-------|-----|------|----|-------|
| Linear Regression | 66,546.72 | 99,373.56 | 0.8368 | 0.8375 |
| Random Forest | 9,704.75 | 19,557.65 | 0.9937 | 0.9902 |
| Rule baseline | 0.0 | 0.0 | 1.0 | � |

**Best ML model: Random Forest** (lowest RMSE). The rule-based baseline is exact by
construction (it defines the target), so it trivially scores perfectly � reported
honestly. Random Forest best approximates the rule among ML models but cannot
extrapolate beyond the training income range (underpredicts very high incomes).

## Train
```bash
cd ai-service
pip install -r requirements.txt
python src/affordability/train.py
```

## Predict
```python
from src.affordability.predict import advise
fin = dict(monthly_income=60000, other_income=5000, monthly_expenses=20000,
           existing_emi=5000, existing_loans=1, work_experience=6,
           employment_type="salaried")
advise(fin, requested_amount=300000, annual_rate=10, months=24)
```

## Prediction examples (executed)
| Case | Recommended | Rule limit | Predicted | EMI | DTI% |
|------|-------------|-----------|-----------|-----|------|
| High income, low EMI | ?500,000 | ?1,473,618 | ?991,752 | ?23,072 | 12.54 |
| Low income, high EMI | ?0 | ?0 | ?200 | ?0 | 60.0 |
| High expenses | ?100,000 | ?199,054 | ?201,557 | ?8,792 | 17.58 |
| Zero EMI capacity | ?0 | ?0 | ?250 | ?0 | 40.0 |
| Long tenure (60m) | ?300,000 | ?1,240,464 | ?1,094,115 | ?6,228 | 12.03 |

## Validation (executed)
- No negative recommended amounts.
- Recommended amount never exceeds the rule-based limit (asserted).
- EMI/repayment/interest math verified.
- Model loads from saved artifacts.
- Repeated predictions are reproducible (identical output).
- Invalid/empty inputs handled safely (recommendation 0).

## Limitations
- Synthetic, rule-generated target; not real credit risk.
- Random Forest underpredicts beyond training income range.
- Advisory only; the rule limit is the hard safety constraint.
- Not yet integrated into the React frontend.

---

# Loan Default Prediction Model (Step 8.3)

## Purpose
Experimental binary classifier predicting whether a loan application is likely to
default (0 = non-default, 1 = default). Trained on **synthetic** data. Predictions
are experimental and must **not** be treated as real-world credit-risk estimates.
A HIGH risk prediction must **not** auto-reject; an authorized admin decides.

## Data & target
- Sources: `borrowers.csv` + `loan_applications.csv` joined on `borrower_id`.
- Target: `defaulted` (from `loan_applications.csv`), generated by the documented
  logistic rule in Step 8.1 (DTI, LTI, existing loans, employment, income).
- Rows: 20,000 applications; default distribution � {0: 16915, 1: 3085} (~15.4%).

## Features (application-time only)
monthly_income, other_income, monthly_expenses, existing_emi, existing_loans,
work_experience, requested_amount, interest_rate, tenure_months,
loan_to_income_ratio, debt_to_income_ratio, employment_type.
**Excluded:** ids, application_status, is_synthetic, and all repayment/future
fields (paid_date, repayment_status, days_late, transactions).

## Leakage prevention
- Only application-time columns used; repayment/outcome data never enters features.
- Train/test split before fitting preprocessing; imputer/scaler/one-hot fit on train only.
- Target and target-derived columns excluded from inputs.

## Models
- Logistic Regression (class_weight='balanced')
- Random Forest (class_weight='balanced')
Stratified split (random_state=42), 3-fold CV ROC-AUC on train, threshold chosen on
out-of-fold validation (max F1), test set untouched until final evaluation.

## Results (test set)
| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | CV ROC-AUC |
|-------|----------|-----------|--------|----|---------|-----------|
| Logistic Regression | 0.8218 | 0.4468 | 0.6532 | 0.5306 | 0.8532 | 0.8477 |
| Random Forest | 0.8133 | 0.4330 | 0.6807 | 0.5293 | 0.8424 | 0.8280 |

**Selected model: Logistic Regression** (highest test ROC-AUC), **threshold = 0.65**
(chosen on validation to balance precision/recall; not 0.5).

Confusion matrix (LR, threshold 0.65): TN=2884, FP=499, FN=214, TP=403.
- False positives (FP): non-default borrowers flagged default ? may lose good borrowers.
- False negatives (FN): default borrowers missed ? higher credit loss.
Recall and precision both matter: high recall catches more defaults; high precision
avoids wrongly rejecting good borrowers.

## Risk categories (configurable, not guarantees)
LOW [0.00�0.30), MEDIUM [0.30�0.60), HIGH [0.60�1.00].

## Example prediction (executed)
Typical borrower ? p=0.2379 (23.79%) LOW; high income/low EMI ? 11.48% LOW;
low income/high EMI ? 52.54% MEDIUM; high existing debt ? 54.35% MEDIUM.

## Structure
```
src/default_prediction/
  config.py  preprocessing.py  evaluation.py  train.py  predict.py  __init__.py
models/default_prediction/  (default_model.joblib, default_config.json)
evaluation/default_prediction_metrics.json
evaluation/plots/default_prediction/  (confusion_matrix, roc_curve,
  precision_recall_curve, feature_importance, model_comparison)
notebooks/default_prediction.ipynb
```

## Run
```bash
cd ai-service
python src/default_prediction/train.py
python src/default_prediction/predict.py
```

## Limitations
- Synthetic data; not real lending performance.
- Moderate precision (~0.45) ? many false positives at chosen threshold.
- Advisory only; rule/admin retains final authority. Not integrated into React yet.

---

# SHAP Explainability for Default Prediction (Step 8.4)

## What SHAP explains
Per-prediction and global contributions of each feature to the Logistic Regression
default model's output. SHAP explains the **model**, not causation, and does not
prove a borrower will default.

## Method
- `shap.LinearExplainer` on the trained LogisticRegression estimator.
- Background dataset: **training data only** (200 rows, same stratified split as training).
- Transformed features (scaled numerics + one-hot categoricals) are explained; names
  mapped back to readable originals (e.g. `num__debt_to_income_ratio` ? `debt_to_income_ratio`).
- **Scale: log-odds.** Invariant verified: `sum(SHAP) + expected_value == model log-odds`
  (diff < 1e-4). `expected_value` for the demo = -0.978991.

## Global top 5 features (mean |SHAP|)
1. loan_to_income_ratio (1.0991)
2. employment_type_salaried (0.3338)
3. debt_to_income_ratio (0.2988)
4. existing_loans (0.1625)
5. employment_type_business (0.0936)

## Files
- `src/default_prediction/explain.py` � `explain_default_prediction()`, `global_explanations()`
- `evaluation/shap/global_feature_importance.json`
- `evaluation/shap/shap_summary.png` (beeswarm)
- `evaluation/shap/shap_feature_importance.png` (bar)

## Individual explanation (executed, typical borrower)
```json
{
  "default_probability": 0.2379,
  "risk_category": "LOW",
  "threshold": 0.65,
  "explanation_scale": "log-odds",
  "top_factors": [
    {"feature": "loan_to_income_ratio", "value": 4.6, "impact": "increases_risk", "shap_value": 0.625131},
    {"feature": "employment_type_salaried", "value": 1.0, "impact": "decreases_risk", "shap_value": -0.347958},
    {"feature": "debt_to_income_ratio", "value": 0.18, "impact": "decreases_risk", "shap_value": -0.319610}
  ],
  "explanation": "loan_to_income_ratio pushed the predicted default risk higher (SHAP +0.6251 on log-odds scale)."
}
```

## Run
```bash
cd ai-service
python src/default_prediction/explain.py
```

## Limitations
- Explains a model trained on **synthetic** data; not real credit risk.
- Log-odds scale; sign shows direction, magnitude shows contribution � not causation.
- One explainer per process; artifacts loaded fresh each run.
- Not integrated into React (FastAPI-ready).

---

# Fraud & Anomaly Detection (Step 8.5)

## Algorithm
`sklearn.ensemble.IsolationForest` (n_estimators=200, `contamination=0.03`, random_state=42).
Two separate pipelines: **applications** (unsupervised � no is_anomaly labels exist) and
**transactions** (evaluated against synthetic `is_anomaly` labels, used only for evaluation).

## Features
- Applications: monthly_income, other_income, monthly_expenses, existing_emi, existing_loans,
  work_experience, requested_amount, interest_rate, tenure_months, loan_to_income_ratio,
  debt_to_income_ratio, employment_type.
- Transactions: amount, dayofweek, day, month (from transaction_date), transaction_type,
  transaction_frequency, transaction_status.
**Excluded:** ids (kept only for traceability), `defaulted`, application outcomes, future
repayment data, `is_anomaly` (label), `is_synthetic`.

## Evaluation (transactions, test set vs synthetic labels)
| Metric | Value |
|--------|-------|
| Precision | 0.080 |
| Recall | 0.078 |
| F1 | 0.079 |
| ROC-AUC | 0.765 |
| Anomaly rate | 0.029 |
| False-positive rate | 0.027 |

Confusion matrix: TN=5660, FP=160, FN=166, TP=14. Low precision is expected: anomalies are
rare and magnitude-driven; Isolation Forest flags for **human review**, not auto-rejection.

## Prototype status & calibration (important)
This is an **uncalibrated prototype**. At the current threshold the model detected only
**14** actual anomalies but incorrectly flagged **160** normal transactions
(precision ? 0.08, recall ? 0.08). ROC-AUC ? 0.765 shows it can rank anomalies above
normal transactions, but the threshold needs calibration before any practical use.

For this demonstration:
- Keep the current model as a **prototype**.
- Every flagged record is marked **REVIEW_REQUIRED** (never auto-rejected or blocked).
- Anomaly labels (`is_anomaly`) are **synthetic**, injected for evaluation only.
- No application is rejected and no transaction is blocked by this module.

## Output functions
- `detect_application_anomalies(application_data)`
- `detect_transaction_anomalies(transaction_data)`
Each returns record_id, anomaly_score, flag (NORMAL / REVIEW_REQUIRED), risk_level
(LOW/MEDIUM/HIGH), main_unusual_features (transparent rule-based), explanation.

## Example (executed)
- Normal app ? NORMAL / LOW.
- Unusually high amount (?50L, LTI 80, DTI 1.5) ? REVIEW_REQUIRED / HIGH.
- Normal transaction ? NORMAL / LOW.
- Unusually large transaction (?90L investment) ? REVIEW_REQUIRED / HIGH.

## Files
`src/fraud_detection/{config,preprocessing,train,predict,__init__}.py`,
`models/fraud_detection/*.joblib`, `evaluation/fraud_detection/metrics.json`,
`evaluation/fraud_detection/plots/{transaction_confusion_matrix,transaction_roc}.png`.

## Run
```bash
cd ai-service
python src/fraud_detection/train.py
python src/fraud_detection/predict.py
```

## Limitations
- Synthetic data; anomalies are injected patterns, not real fraud.
- Low precision; many flags are false positives � human review required.
- Isolation Forest gives no native feature attribution; unusual features are rule-based.
- Not integrated into React (FastAPI-ready). Does not modify other modules.

---

# Lender Recommendation System (Step 8.6)

## Algorithm
Content-based filtering with a **weighted similarity score**. For each eligible loan the
engine computes five component scores in [0,100] and combines them with configurable
weights (must total 1.0):

| Component | Weight | Meaning |
|-----------|--------|---------|
| Budget compatibility | 25% | available_budget vs requested_amount |
| Investment range compatibility | 20% | recommended amount within [min,max] |
| Tenure compatibility | 15% | requested tenure vs preferred_duration |
| Risk preference | 25% | lender risk_level vs model default-prob band |
| Expected return | 15% | interest_rate vs expected_return |

A cosine similarity over the numeric preference vector [budget, duration, expected_return]
vs [requested, tenure, interest_rate] is reported and used as a sort tie-breaker.

The **match score is NOT a default probability and NOT a guarantee of returns or safety.**

## Risk integration
Reuses the existing default prediction model via `predict_default` (no retraining, no
modification). The predicted default probability is mapped to a band (LOW/MEDIUM/HIGH) and
compared with the lender's risk preference. SHAP values are not used as a probability; fraud
flags are not treated as confirmed fraud. Match score, predicted default probability, and
fraud review status are reported separately.

## Eligibility rules
Approved only; not fully funded; repayment_status != COMPLETED; remaining >= min_investment.
Recommended amount never exceeds available budget, remaining funding, or max_investment, and
is never below min_investment. Duplicate application ids are skipped. Missing lender
preferences fall back to a neutral score (50) and are flagged unavailable.

## Reusable function
`recommend_loans_for_lender(lender_profile, available_loans)` in
`src/recommendation/engine.py`. Returns a list (sorted by match_score desc) of dicts with:
application_id, recommended_investment, match_score, budget_match, investment_range_match,
tenure_match, risk_match, expected_return_match, preference_cosine_similarity,
predicted_default_probability, predicted_risk_category, funding_status, explanation.

## API
FastAPI app (`app.py`):
- `GET /health`
- `POST /recommendations` � body `{lender_profile, available_loans}`
- `GET /recommendations/lender/{lender_id}` � 422 by design (no DB access; the authenticated
  Node backend resolves lender_id server-side and POSTs the assembled data).

## Security
- **AI service is bound to `127.0.0.1` only** � never exposed publicly. Keep it that way.
- **Shared-secret protection:** when `AI_SERVICE_TOKEN` is set (in both the backend root `.env`
  and `ai-service/.env`), the AI service requires a matching `X-AI-Token` header on
  `/recommendations`. Requests without/with a wrong token get `401`. This restricts the
  service to backend-to-AI communication. The Node client (`aiClient.js`) sends the header
  automatically from `AI_SERVICE_TOKEN`.
- **Recommendations never authorize investments.** The Node `invest()` path independently
  re-validates amount > 0, `minAmount`/`maxAmount` policy limits, remaining lender budget,
  APPROVED status, and remaining unfunded amount (with an atomic `$expr` guard). Verified by
  `test_reco_invest.mjs` (6 checks: below-min, exceeds-remaining, exceeds-budget, valid,
  funding-update, re-invest-beyond-remaining).
- The client never supplies a lender id; the Node backend derives it from the authenticated
  session (`x-user-id`), and the route is guarded by `requireAuth, requireRole("lender")`.

## Example (executed)
```json
{
  "application_id": "6b10592e4ff30984a5f7b32d",
  "recommended_investment": 120000,
  "match_score": 90,
  "budget_match": 100,
  "investment_range_match": 100,
  "tenure_match": 100,
  "risk_match": 60,
  "expected_return_match": 100,
  "predicted_default_probability": 0.048,
  "predicted_risk_category": "LOW",
  "funding_status": "NOT_FUNDED",
  "explanation": "This application aligns well with your available budget and your preferred investment range. ..."
}
```

## Files
`src/recommendation/{config,engine,__init__,test_engine}.py`, `app.py`.

## Run
```bash
cd ai-service
python src/recommendation/test_engine.py          # 21 tests
python -m uvicorn app:app --host 127.0.0.1 --port 8000 --env-file .env
```
```bash
# from project root � proves invest() re-validates independently (6 checks)
node test_reco_invest.mjs
```

## Limitations
- Preference-similarity score only; not a credit-risk or returns guarantee.
- Model trained on synthetic data; default probability is experimental.
- AI service has no DB access; Node owns data fetching + authentication.
- Requires the AI service running for the Node `/api/lender/recommendations` endpoint.

---

# Role-Based AI Chatbot (Step 8.7)

## Architecture
- **React** chat interface (`components/Chatbot.jsx`) on the Borrower/Lender/Admin dashboards.
- **Node.js** is the authentication/authorization layer: it derives the user id + role from the
  session, assembles a **role-scoped context** (only the caller's own permitted records), calls
  the AI service, and stores the conversation.
- **Python FastAPI** (`POST /chat`) generates the reply. It uses an **LLM when `OPENAI_API_KEY`
  is configured**; otherwise it returns a clearly-labelled **deterministic fallback** built from
  the provided context. It never pretends an LLM answered when none is configured.
- **MongoDB** `conversations` collection stores messages per authenticated user.

## LLM provider & configuration
- Providers: **OpenAI** (default `gpt-4o-mini`) or **Google Gemini** (`gemini-3.5-flash-lite`).
- Env vars (AI service, server-side only):
  - `OPENAI_PROVIDER=gemini` (or `openai`) � selects the provider.
  - `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_BASE_URL` (Gemini).
  - `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL` (OpenAI).
- If no key is configured, replies are appended with `[LLM not configured � deterministic
  fallback answer.]` and `llm_configured:false` is returned. No key is ever placed in React.

## Role-specific capabilities
- **Borrower:** application status, EMI, total interest, affordability (reuses affordability
  model), predicted default risk (reuses default model), upcoming repayments, missed-payment info.
- **Lender:** preference matches & why (reuses recommendation engine), invested amount, remaining
  budget, funding status, portfolio summary, meaning of default probability.
- **Admin:** pending counts, lending/repayment statistics, SHAP risk-factor guidance, fraud-review
  status, applications needing attention. **Admin chat cannot approve/reject or move money.**

## API endpoints (Node)
- `POST /api/chat/message` � body `{ "message": "..." }` (no user id/role accepted from client).
- `GET /api/chat/conversations` � list the caller's conversations.
- `GET /api/chat/conversations/:id` � one conversation (ownership enforced).
- `DELETE /api/chat/conversations/:id` � delete / start new chat (ownership enforced).
- AI service: `POST /chat` (token-protected, localhost only).

## Security implementation
- Every chat request requires `requireAuth`; role and user id come from the backend session,
  never from the request body. Cross-user and cross-role access is rejected (404/403).
- Context is built from role-scoped queries; secrets (PAN, bank name, account number, IFSC,
  API keys) are never included. Prompt-injection text is treated as data and cannot change the
  queries or widen access (verified by `test_chat.mjs`).
- **Known limitation � `x-user-id` auth:** the project authenticates with an `x-user-id` header,
  which is **not production-secure** (it is a bearer-style id with no signature/expiry and could be
  spoofed if the header is guessable). This is documented, not claimed secure. **Recommendation:**
  migrate to verified JWTs (signed, expiring) issued at login and validated by middleware; the
  role/user would then be derived from the token. This was not implemented to avoid breaking the
  existing modules that all use `x-user-id`.

## Conversation storage
- One `Conversation` doc per user+role thread; messages store role/content/sources only. No
  passwords, bank details, or API keys are stored. Users can list/read/delete only their own.

## Tests (executed)
- `node test_chat.mjs` ? **16 passed, 0 failed** (missing auth 401, empty/over-long 400,
  borrower/lender/admin chat ok, llm not configured, cross-user convo 404, owner reads,
  list-own, injection no secret leak, borrower-scoped no admin leak, delete own, cross-user
  delete 404).
- Regression: `python src/recommendation/test_engine.py` ? 21 passed; `node test_reco_invest.mjs`
  ? 6 passed; backend smoke (`/api/loans/me`, `/api/borrower/repayments`, `/api/admin/stats`,
  `/api/health`) ? ok.

## Files
- Backend: `models/Conversation.js`, `services/chat.service.js`, `controllers/chat.controller.js`,
  `routes/chat.routes.js`, `services/aiClient.js` (`requestChat`), `app.js` (mount).
- AI: `src/chat/{service,__init__}.py`, `app.py` (`POST /chat`).
- Frontend: `components/Chatbot.jsx`, `pages/Dashboard.jsx`, `pages/LenderDashboard.jsx`,
  `api.js` (chat methods), `index.css` (chat styles).
- Tests: `test_chat.mjs`.

## Run
```bash
# AI service (token-protected)
cd ai-service && python -m uvicorn app:app --host 127.0.0.1 --port 8000 --env-file .env
# backend + web (project root)
npm run dev
# chat tests (temp API on :3100, AI on :8001) � see test_chat.mjs header
node test_chat.mjs
```

## Known limitations
- Without `OPENAI_API_KEY` the chatbot uses a deterministic fallback (clearly labelled).
- `x-user-id` auth is not production-secure; JWT migration recommended.
- Chat is guidance only; it never guarantees approval, returns, or safety, and admin chat is
  read-only.

---

# AI Advisory Layer (Step 8.8)

Role-scoped advisory functions that reuse the existing default/affordability models (no
retraining). All outputs are estimates/advice for a human, never auto-decisions.

## Capabilities
- **Borrower (Apply page):** shows EMI + affordability for the chosen option AND an
  AI-recommended better option, each with an estimated **acceptance %** (heuristic from the
  default model + affordability; not a guarantee). "Use this option" applies the recommendation.
- **Lender (dashboard detail):** for each approved application, an **invest / cautious / skip**
  verdict with a suggested amount, predicted default probability, DTI, and reasons.
- **Admin (review detail):** an **approve / reject / additional-info** recommendation with
  reasons and risk factors. "Use as reason" prefills the decision; the reason is stored on the
  application and shown to the borrower as "Admin Explanation".
- **Lender recommendations** (8.6) already rank applications by preference + default risk.

## API
- AI service: `POST /advisory` � body `{kind: borrower|lender|admin, data:{...}}` (token-protected).
- Node (role-guarded):
  - `POST /api/ai/borrower` (borrower) `{requestedAmount, tenureMonths}`
  - `GET /api/ai/lender/:id` (lender)
  - `GET /api/ai/admin/:id` (admin)

## Files
- AI: `src/advisory/{service,__init__,test_advisory}.py`, `app.py` (`POST /advisory`).
- Backend: `services/advisory.service.js`, `controllers/advisory.controller.js`,
  `routes/advisory.routes.js`, `services/aiClient.js` (`requestAdvisory`), `app.js` (mount `/api/ai`).
- Frontend: `pages/ApplyLoan.jsx`, `pages/LenderDashboard.jsx`, `pages/AdminApplications.jsx`,
  `api.js` (advisory methods).

## Tests (executed)
- `python src/advisory/test_advisory.py` ? 16 passed.
- `node test_advisory.mjs` ? 8 passed (borrower/lender/admin ok; role 403s; missing auth 401).
- Regression: chat 17 passed, invest 6 passed, recommendation 21 passed.

## Run
```bash
cd ai-service && python -m uvicorn app:app --host 127.0.0.1 --port 8000 --env-file .env
cd .. && npm run dev
```

## Known limitations
- Acceptance % is a heuristic from a synthetic model, not a real approval probability.
- Advisory only; admin/lender/borrower make the final decision. No auto-approve/reject or funds movement.

## Hybrid Gemini layer (models + LLM)
- The ML numbers (default probability, affordability, DTI) remain the **source of truth**.
- When a Gemini/OpenAI key is configured, a **natural-language `summary`** is added to every
  borrower/lender/admin advisory, and an **`overview`** narrative is added to the lender
  recommendations response (`llm_generated:true`). If the LLM is unavailable, the deterministic
  result is returned unchanged (`llm_generated:false`). Reuses `src/chat/service.py` LLM helpers.
