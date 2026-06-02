FROM python:3.11-slim@sha256:a3ab0b966bc4e91546a033e22093cb840908979487a9fc0e6e38295747e49ac0

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc libpq-dev libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY services/shared /app/_dissipate_shared_pkg
COPY services/worker-shared /app/shared
COPY services/steganalysis/requirements.txt /app/worker/requirements.txt
COPY services/steganalysis/pyproject.toml /app/worker/pyproject.toml
COPY services/steganalysis/src /app/worker/src
COPY services/steganalysis/models /app/worker/models

RUN pip install --no-cache-dir --require-hashes \
    --extra-index-url https://download.pytorch.org/whl/cpu \
    -r /app/worker/requirements.txt \
    && pip install --no-cache-dir --no-deps /app/_dissipate_shared_pkg /app/worker

ENV PYTHONPATH="/app:/app/worker/src"
ENV PYTHONUNBUFFERED=1
ENV STEGO_MODEL_PATH="/app/worker/models/stego_efficientnet.pt"

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import sys; sys.exit(0)" || exit 1

CMD ["python", "-m", "stego_worker"]
