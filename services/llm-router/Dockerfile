FROM python:3.11-slim
WORKDIR /app
RUN pip install --no-cache-dir fastapi uvicorn httpx structlog jsonschema
COPY main.py .
EXPOSE 3457
CMD ["python", "main.py"]
