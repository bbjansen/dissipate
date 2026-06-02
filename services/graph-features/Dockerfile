FROM python:3.11-slim@sha256:a3ab0b966bc4e91546a033e22093cb840908979487a9fc0e6e38295747e49ac0

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends gcc libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Worker dependencies (locked with hashes)
COPY services/graph-features/requirements.txt /app/worker/requirements.txt
COPY services/graph-features/pyproject.toml /app/worker/pyproject.toml
COPY services/graph-features/src /app/worker/src
RUN pip install --no-cache-dir --require-hashes -r /app/worker/requirements.txt \
    && pip install --no-cache-dir --no-deps /app/worker

# Shared libraries on PYTHONPATH (no pip install — just importable directories)
COPY services/shared/dissipate_shared /app/lib/dissipate_shared
COPY services/worker-shared /app/lib/shared

ENV PYTHONPATH="/app/lib:/app/worker/src"
ENV PYTHONUNBUFFERED=1

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import sys; sys.exit(0)" || exit 1

CMD ["python", "-m", "graph_features"]
