FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc libpq-dev libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY services/shared /app/_dissipate_shared_pkg
COPY services/worker-shared /app/shared
COPY services/clip-embeddings/requirements.txt /app/worker/requirements.txt
COPY services/clip-embeddings/pyproject.toml /app/worker/pyproject.toml
COPY services/clip-embeddings/src /app/worker/src

RUN pip install --no-cache-dir --require-hashes \
    --extra-index-url https://download.pytorch.org/whl/cpu \
    -r /app/worker/requirements.txt \
    && pip install --no-cache-dir --no-deps /app/_dissipate_shared_pkg /app/worker

ENV PYTHONPATH="/app:/app/worker/src"
ENV PYTHONUNBUFFERED=1

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import sys; sys.exit(0)" || exit 1

CMD ["python", "-m", "clip_worker"]
