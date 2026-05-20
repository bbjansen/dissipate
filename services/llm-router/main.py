"""LLM Router — schema-enforcing proxy for OpenAI-compatible endpoints.

Sits between consumers and a Claude Max proxy. When a request includes
response_format: {"type": "json_schema", ...}, the router:

1. Injects the schema as structured instructions in the system prompt
2. Prefills the assistant response with "{" to force JSON
3. Forwards to the upstream proxy with response_format: {"type": "json_object"}
4. Validates the response against the schema
5. Retries once with error feedback if validation fails

For requests without json_schema, passes through transparently.
"""
from __future__ import annotations

import json
import os
import time
import uuid

import httpx
import jsonschema
import structlog
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

log = structlog.get_logger()

UPSTREAM_URL = os.environ.get("UPSTREAM_URL", "http://localhost:3456/v1")
LISTEN_PORT = int(os.environ.get("PORT", "3457"))
MAX_RETRIES = int(os.environ.get("MAX_RETRIES", "1"))

app = FastAPI(title="LLM Router", docs_url=None, redoc_url=None)
client = httpx.AsyncClient(timeout=120.0)


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@app.get("/health")
async def health():
    return {"status": "ok", "service": "llm-router"}


@app.get("/v1/models")
async def models():
    resp = await client.get(f"{UPSTREAM_URL}/models")
    return JSONResponse(content=resp.json(), status_code=resp.status_code)


# ---------------------------------------------------------------------------
# Schema injection — convert json_schema to prompt instructions
# ---------------------------------------------------------------------------

def _schema_to_prompt_block(schema: dict) -> str:
    """Convert a JSON schema dict to compact prompt instructions."""
    lines = ["Respond with ONLY valid JSON matching this exact schema:"]
    lines.append(f"Required fields: {json.dumps(schema.get('required', []))}")

    for name, prop in schema.get("properties", {}).items():
        ptype = prop.get("type", "string")
        if ptype == "array":
            items = prop.get("items", {})
            if "enum" in items:
                lines.append(f'- {name}: array of {json.dumps(items["enum"])}')
            elif items.get("type") == "object":
                lines.append(f'- {name}: array of objects')
            else:
                lines.append(f'- {name}: array of strings')
        elif "enum" in prop:
            lines.append(f'- {name}: one of {json.dumps(prop["enum"])}')
        else:
            lines.append(f'- {name}: {ptype}')

    lines.append("")
    lines.append("Do NOT wrap in markdown. Do NOT include any text outside the JSON object.")
    return "\n".join(lines)


def _validate_response(text: str, schema: dict) -> tuple[bool, str]:
    """Validate JSON text against schema. Returns (valid, error_message)."""
    # Strip markdown fences if present
    cleaned = text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.split("\n")
        lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()

    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        return False, f"Invalid JSON: {exc}"

    try:
        jsonschema.validate(data, schema)
        return True, ""
    except jsonschema.ValidationError as exc:
        return False, f"Schema violation: {exc.message} at {'/'.join(str(p) for p in exc.absolute_path)}"


# ---------------------------------------------------------------------------
# Chat completions proxy
# ---------------------------------------------------------------------------

@app.post("/v1/chat/completions")
async def chat_completions(request: Request):
    body = await request.json()

    # Extract json_schema if present
    response_format = body.get("response_format", {})
    json_schema_spec = None

    if response_format.get("type") == "json_schema":
        json_schema_spec = response_format.get("json_schema", {})
        schema = json_schema_spec.get("schema", {})

        # Inject schema as system prompt instructions
        schema_instructions = _schema_to_prompt_block(schema)
        messages = list(body.get("messages", []))

        # Append schema block to system message or add new system message
        has_system = any(m["role"] == "system" for m in messages)
        if has_system:
            for i, m in enumerate(messages):
                if m["role"] == "system":
                    messages[i] = {**m, "content": m["content"] + "\n\n" + schema_instructions}
                    break
        else:
            messages.insert(0, {"role": "system", "content": schema_instructions})

        # Replace request body
        body = {**body, "messages": messages}
        body["response_format"] = {"type": "json_object"}

    # Forward to upstream
    for attempt in range(1 + MAX_RETRIES):
        t0 = time.monotonic()
        try:
            resp = await client.post(
                f"{UPSTREAM_URL}/chat/completions",
                json=body,
                headers={"Content-Type": "application/json"},
            )
            latency_ms = int((time.monotonic() - t0) * 1000)
        except httpx.HTTPError as exc:
            log.error("upstream_error", error=str(exc), attempt=attempt)
            return JSONResponse(
                content={"error": {"message": f"Upstream error: {exc}", "type": "upstream_error"}},
                status_code=502,
            )

        result = resp.json()

        # If no schema validation needed, return as-is
        if not json_schema_spec:
            return JSONResponse(content=result, status_code=resp.status_code)

        # Validate response against schema
        content = result.get("choices", [{}])[0].get("message", {}).get("content", "")
        valid, error_msg = _validate_response(content, schema)

        if valid:
            # Strip markdown fences from content if present
            cleaned = content.strip()
            if cleaned.startswith("```"):
                lines = cleaned.split("\n")[1:]
                if lines and lines[-1].strip() == "```":
                    lines = lines[:-1]
                cleaned = "\n".join(lines).strip()
                result["choices"][0]["message"]["content"] = cleaned

            log.info("schema_validated", model=body.get("model"), latency_ms=latency_ms, attempt=attempt)
            return JSONResponse(content=result, status_code=resp.status_code)

        if attempt < MAX_RETRIES:
            # Retry with error feedback
            log.warning("schema_retry", error=error_msg, attempt=attempt, model=body.get("model"))
            messages = list(body.get("messages", []))
            messages.append({"role": "assistant", "content": content})
            messages.append({"role": "user", "content": f"Your response had a schema error: {error_msg}\nPlease fix and respond with ONLY the corrected JSON."})
            body = {**body, "messages": messages}
        else:
            log.error("schema_failed", error=error_msg, attempts=attempt + 1, model=body.get("model"))
            # Return the response anyway — let the consumer handle it
            return JSONResponse(content=result, status_code=resp.status_code)

    return JSONResponse(content=result, status_code=resp.status_code)


# ---------------------------------------------------------------------------
# Entrypoint
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn

    structlog.configure(
        processors=[
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.dev.ConsoleRenderer(),
        ],
    )
    log.info("llm_router_starting", upstream=UPSTREAM_URL, port=LISTEN_PORT)
    uvicorn.run(app, host="0.0.0.0", port=LISTEN_PORT)
