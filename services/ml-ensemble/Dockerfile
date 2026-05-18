FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends gcc libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY services/ml-ensemble/pyproject.toml /app/worker/pyproject.toml
COPY services/ml-ensemble/src /app/worker/src
COPY services/ml-ensemble/models /app/worker/models
RUN pip install --no-cache-dir /app/worker

COPY services/shared/dissipate_shared /app/lib/dissipate_shared
COPY services/worker-shared /app/lib/shared

ENV PYTHONPATH="/app/lib:/app/worker/src"
ENV PYTHONUNBUFFERED=1
ENV MODELS_DIR="/app/worker/models"

CMD ["python", "-m", "ml_ensemble_worker"]
