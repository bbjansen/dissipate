FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc libpq-dev libgl1-mesa-glx libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY services/shared /app/dissipate_shared
COPY services/worker-shared /app/shared
COPY services/clip-embeddings/pyproject.toml /app/worker/pyproject.toml
COPY services/clip-embeddings/src /app/worker/src

RUN pip install --no-cache-dir \
    --extra-index-url https://download.pytorch.org/whl/cpu \
    /app/dissipate_shared /app/worker

ENV PYTHONPATH="/app:/app/worker/src"
ENV PYTHONUNBUFFERED=1

CMD ["python", "-m", "clip_worker"]
