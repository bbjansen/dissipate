"""LLM Router — schema-enforcing proxy for Claude Max.

Sits between consumers and the Claude Max proxy. When a request includes
response_format: {"type": "json_schema", ...}, the router:

1. Injects required fields + enum constraints into the system prompt
2. Adds assistant prefill with "{" to force JSON output
3. Forwards to upstream with json_object mode
4. Validates response: checks JSON validity + required keys + enum values
5. Retries up to MAX_RETRIES times with explicit error feedback
6. Strips markdown fences from responses

For requests without json_schema, passes through transparently.
"""
from __future__ import annotations

import json
import os
import time

import httpx
import structlog
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

log = structlog.get_logger()

UPSTREAM_URL = os.environ.get("UPSTREAM_URL", "http://localhost:3456/v1")
LISTEN_PORT = int(os.environ.get("PORT", "3457"))
MAX_RETRIES = int(os.environ.get("MAX_RETRIES", "2"))

app = FastAPI(title="LLM Router", docs_url=None, redoc_url=None)
client = httpx.AsyncClient(timeout=120.0)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "llm-router"}


@app.get("/v1/models")
async def models():
    resp = await client.get(f"{UPSTREAM_URL}/models")
    return JSONResponse(content=resp.json(), status_code=resp.status_code)


# ---------------------------------------------------------------------------
# Schema → prompt conversion
# ---------------------------------------------------------------------------

def _build_schema_prompt(schema: dict) -> str:
    """Build a compact but complete schema enforcement prompt."""
    required = schema.get("required", [])
    props = schema.get("properties", {})

    lines = [
        "OUTPUT FORMAT: Respond with a single JSON object. No markdown, no explanation.",
        f"ALL of these {len(required)} fields are REQUIRED (missing any = failure):",
        "",
    ]

    for field_name in required:
        prop = props.get(field_name, {})
        ptype = prop.get("type", "string")

        if ptype == "array":
            items = prop.get("items", {})
            min_i = prop.get("minItems", 0)
            max_i = prop.get("maxItems", "?")
            if "enum" in items:
                enums = items["enum"]
                lines.append(f'  "{field_name}": [{min_i}-{max_i}] from {json.dumps(enums)}')
            elif items.get("type") == "object":
                lines.append(f'  "{field_name}": [{min_i}-{max_i}] objects')
            else:
                lines.append(f'  "{field_name}": [{min_i}-{max_i}] strings')
        elif "enum" in prop:
            lines.append(f'  "{field_name}": one of {json.dumps(prop["enum"])}')
        else:
            lines.append(f'  "{field_name}": {ptype}')

    lines.append("")
    lines.append("CRITICAL: Include ALL fields above. Use \"none\"/[\"none\"]/\"\" for absent values.")
    return "\n".join(lines)


def _strip_fences(text: str) -> str:
    """Strip markdown code fences if present."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.split("\n")
        lines = lines[1:]  # remove opening fence
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]  # remove closing fence
        cleaned = "\n".join(lines).strip()
    return cleaned


def _validate_response(text: str, schema: dict) -> tuple[dict | None, str]:
    """Parse and validate. Returns (parsed_data, error_message). Error empty if valid."""
    cleaned = _strip_fences(text)

    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        return None, f"Invalid JSON: {exc}"

    # Check required keys
    required = set(schema.get("required", []))
    present = set(data.keys())
    missing = required - present
    if missing:
        return None, f"Missing required fields: {sorted(missing)}"

    # Check enum values for top-level fields
    props = schema.get("properties", {})
    violations = []
    for field_name, prop in props.items():
        if field_name not in data:
            continue
        val = data[field_name]
        if prop.get("type") == "string" and "enum" in prop:
            if val not in prop["enum"]:
                violations.append(f"{field_name}={val!r} not in {prop['enum']}")
        elif prop.get("type") == "array" and "enum" in prop.get("items", {}):
            valid_vals = set(prop["items"]["enum"])
            if isinstance(val, list):
                bad = [v for v in val if v not in valid_vals]
                if bad:
                    violations.append(f"{field_name} has invalid values: {bad}")

    if violations:
        return None, f"Invalid enum values: {'; '.join(violations[:3])}"

    return data, ""


# ---------------------------------------------------------------------------
# Chat completions proxy
# ---------------------------------------------------------------------------

@app.post("/v1/chat/completions")
async def chat_completions(request: Request):
    body = await request.json()

    response_format = body.get("response_format", {})
    schema = None

    if response_format.get("type") == "json_schema":
        json_schema_spec = response_format.get("json_schema", {})
        schema = json_schema_spec.get("schema", {})

        # Build schema enforcement prompt
        schema_prompt = _build_schema_prompt(schema)
        messages = list(body.get("messages", []))

        # Inject into system message
        has_system = any(m["role"] == "system" for m in messages)
        if has_system:
            for i, m in enumerate(messages):
                if m["role"] == "system":
                    messages[i] = {**m, "content": m["content"] + "\n\n" + schema_prompt}
                    break
        else:
            messages.insert(0, {"role": "system", "content": schema_prompt})

        # Add assistant prefill to force JSON start
        messages.append({"role": "assistant", "content": "{"})

        body = {**body, "messages": messages}
        body["response_format"] = {"type": "json_object"}

    # Forward to upstream (with retries for schema validation)
    max_attempts = (1 + MAX_RETRIES) if schema else 1
    last_content = ""
    last_result = None

    for attempt in range(max_attempts):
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

        last_result = resp.json()

        # No schema validation needed — pass through
        if not schema:
            return JSONResponse(content=last_result, status_code=resp.status_code)

        # Extract content — handle prefill (response may not include the leading "{")
        raw_content = last_result.get("choices", [{}])[0].get("message", {}).get("content", "")
        # Prepend "{" if we used assistant prefill and response doesn't start with it
        if raw_content and not raw_content.strip().startswith("{"):
            raw_content = "{" + raw_content
        elif not raw_content:
            raw_content = "{"

        last_content = raw_content

        # Validate
        data, error_msg = _validate_response(raw_content, schema)

        if data is not None:
            # Success — return cleaned response
            last_result["choices"][0]["message"]["content"] = json.dumps(data)
            log.info("schema_validated", model=body.get("model"), latency_ms=latency_ms, attempt=attempt)
            return JSONResponse(content=last_result, status_code=resp.status_code)

        # Retry with error feedback
        if attempt < max_attempts - 1:
            log.warning("schema_retry", error=error_msg, attempt=attempt, model=body.get("model"))
            messages = list(body.get("messages", []))
            # Remove the assistant prefill we added
            if messages and messages[-1].get("role") == "assistant":
                messages = messages[:-1]
            # Add the failed response and error
            messages.append({"role": "assistant", "content": raw_content})
            messages.append({"role": "user", "content": f"ERROR: {error_msg}\n\nFix the JSON and respond with ONLY the complete corrected object. Include ALL required fields."})
            # Re-add assistant prefill
            messages.append({"role": "assistant", "content": "{"})
            body = {**body, "messages": messages}
        else:
            log.error("schema_failed", error=error_msg, attempts=attempt + 1, model=body.get("model"))

    # Return last response even if validation failed — let consumer handle
    return JSONResponse(content=last_result, status_code=200)


if __name__ == "__main__":
    import uvicorn

    structlog.configure(
        processors=[
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.dev.ConsoleRenderer(),
        ],
    )
    log.info("llm_router_starting", upstream=UPSTREAM_URL, port=LISTEN_PORT, max_retries=MAX_RETRIES)
    uvicorn.run(app, host="0.0.0.0", port=LISTEN_PORT)
