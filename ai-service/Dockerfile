# ai-service/Dockerfile
# Multi-stage build for smaller image (optional - single stage is fine for demo)

FROM python:3.11-slim AS builder
WORKDIR /app
COPY ai-service/requirements.txt .
RUN pip install --no-cache-dir --user -r requirements.txt

FROM python:3.11-slim
WORKDIR /app
COPY --from=builder /root/.local /root/.local
ENV PATH=/root/.local/bin:$PATH

COPY ai-service/ .

# Train models at build time (ensures .joblib files exist)
# This adds ~2-3 min to build but guarantees models are present
RUN python src/affordability/train.py && \
    python src/default_prediction/train.py && \
    python src/fraud_detection/train.py

EXPOSE 8000
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]