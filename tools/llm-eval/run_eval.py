#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-only
"""Small-LLM eval harness for dissipate's cognitive enrichment.

Runs the real 6-way enrichment fan-out (see categories.py) against one or
more Ollama models, in two modes:

  constrained   — Ollama `format`=<json schema>, grammar-masked decoding
  unconstrained — plain "reply with JSON" prompt (the production baseline)

and reports, per (model, mode): JSON-valid rate, schema-match rate (incl.
the list-typed fields that fail in production), per-category breakdown,
latency p50/p95, and derived items/min. Optionally scores enum-field
agreement against a designated ground-truth model.

Stdlib only — no pip install. Run:

  python3 run_eval.py --models qwen3:1.7b,qwen3:4b,phi4-mini \
      --modes constrained,unconstrained --limit 15

Requires an Ollama server (default http://127.0.0.1:11434). Pull models
first with `ollama pull <name>`.
"""
from __future__ import annotations

import argparse
import json
import os
import statistics
import time
import urllib.error
import urllib.request
from collections import defaultdict

import categories as cat

HERE = os.path.dirname(os.path.abspath(__file__))


def call_ollama(url: str, model: str, prompt: str, schema: dict | None, timeout: float):
    """Single Ollama /api/chat call. Returns (text, latency_ms, error)."""
    body = {
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "stream": False,
        "options": {"temperature": 0},
    }
    if schema is not None:
        body["format"] = schema
    data = json.dumps(body).encode()
    req = urllib.request.Request(
        f"{url}/api/chat", data=data, headers={"Content-Type": "application/json"}
    )
    t0 = time.monotonic()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            payload = json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return None, int((time.monotonic() - t0) * 1000), f"http {e.code}: {e.read()[:200]!r}"
    except Exception as e:  # noqa: BLE001 — surface any transport error as a row
        return None, int((time.monotonic() - t0) * 1000), f"{type(e).__name__}: {e}"
    latency_ms = int((time.monotonic() - t0) * 1000)
    text = (payload.get("message") or {}).get("content", "")
    return text, latency_ms, None


def parse_json(text: str):
    """Best-effort JSON parse, tolerating markdown fences (matches worker)."""
    raw = (text or "").strip()
    if raw.startswith("```"):
        lines = raw.split("\n")[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        raw = "\n".join(lines).strip()
    try:
        return json.loads(raw), None
    except Exception as e:  # noqa: BLE001
        return None, f"{type(e).__name__}: {str(e)[:80]}"


def load_tweets(path: str, limit: int | None):
    rows = []
    with open(path) as f:
        for line in f:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows[:limit] if limit else rows


def pct(n: int, d: int) -> float:
    return round(100.0 * n / d, 1) if d else 0.0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--models", required=True, help="comma-separated Ollama model tags")
    ap.add_argument("--modes", default="constrained,unconstrained")
    ap.add_argument("--limit", type=int, default=None, help="max tweets (default: all)")
    ap.add_argument("--ollama-url", default=os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434"))
    ap.add_argument("--fixture", default=os.path.join(HERE, "fixtures", "tweets.jsonl"))
    ap.add_argument("--out-dir", default=os.path.join(HERE, "results"))
    ap.add_argument("--timeout", type=float, default=180.0)
    ap.add_argument("--ground-truth", default=None,
                    help="model tag to score enum agreement against (must be in --models)")
    ap.add_argument("--run-name", default="run", help="output subdir name")
    args = ap.parse_args()

    models = [m.strip() for m in args.models.split(",") if m.strip()]
    modes = [m.strip() for m in args.modes.split(",") if m.strip()]
    tweets = load_tweets(args.fixture, args.limit)
    out_dir = os.path.join(args.out_dir, args.run_name)
    os.makedirs(out_dir, exist_ok=True)

    print(f"[eval] {len(tweets)} tweets x {len(models)} models x {len(modes)} modes "
          f"x {len(cat.CATEGORIES)} categories = "
          f"{len(tweets) * len(models) * len(modes) * len(cat.CATEGORIES)} calls")

    rows = []
    # enum predictions[(model, mode)][tweet_id][field] = value — for agreement
    preds: dict = defaultdict(lambda: defaultdict(dict))

    for model in models:
        for mode in modes:
            schema_mode = mode == "constrained"
            wall0 = time.monotonic()
            for tw in tweets:
                for cname, cdef in cat.CATEGORIES.items():
                    prompt = cdef["question"] + tw["text"]
                    schema = cat.json_schema_for(cname) if schema_mode else None
                    text, latency_ms, err = call_ollama(
                        args.ollama_url, model, prompt, schema, args.timeout
                    )
                    parsed, perr = (None, err) if err else parse_json(text)
                    verrs = cat.validate(cname, parsed) if parsed is not None else ["unparsed"]
                    row = {
                        "model": model, "mode": mode, "tweet_id": tw["id"],
                        "bucket": tw.get("bucket", ""), "category": cname,
                        "latency_ms": latency_ms,
                        "json_valid": err is None and perr is None,
                        "schema_match": err is None and perr is None and not verrs,
                        "error": err or perr,
                        "schema_errors": verrs if parsed is not None else None,
                    }
                    rows.append(row)
                    if row["schema_match"] and parsed is not None:
                        for field in cat.ENUM_FIELDS[cname]:
                            preds[(model, mode)][tw["id"]][field] = parsed[field]
            elapsed = time.monotonic() - wall0
            n_items = len(tweets)
            ipm = round(n_items / (elapsed / 60.0), 1) if elapsed > 0 else 0.0
            print(f"[eval] {model} / {mode}: {n_items} items in {elapsed:.0f}s -> {ipm} items/min")

    # ---- write raw rows ----
    with open(os.path.join(out_dir, "results.jsonl"), "w") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")

    # ---- aggregate ----
    agg: dict = defaultdict(lambda: {"n": 0, "json": 0, "schema": 0, "lat": [],
                                     "by_cat": defaultdict(lambda: {"n": 0, "schema": 0})})
    for r in rows:
        a = agg[(r["model"], r["mode"])]
        a["n"] += 1
        a["json"] += 1 if r["json_valid"] else 0
        a["schema"] += 1 if r["schema_match"] else 0
        a["lat"].append(r["latency_ms"])
        bc = a["by_cat"][r["category"]]
        bc["n"] += 1
        bc["schema"] += 1 if r["schema_match"] else 0

    def p(vals, q):
        return int(statistics.quantiles(vals, n=100)[q - 1]) if len(vals) > 1 else (vals[0] if vals else 0)

    # ---- summary.csv ----
    with open(os.path.join(out_dir, "summary.csv"), "w") as f:
        f.write("model,mode,calls,json_valid_pct,schema_match_pct,lat_p50_ms,lat_p95_ms\n")
        for (model, mode), a in agg.items():
            f.write(f"{model},{mode},{a['n']},{pct(a['json'], a['n'])},"
                    f"{pct(a['schema'], a['n'])},{p(a['lat'], 50)},{p(a['lat'], 95)}\n")

    # ---- enum agreement vs ground truth ----
    agreement_md = ""
    gt = args.ground_truth
    if gt and any(m == gt for m, _ in preds.keys()):
        gt_key = (gt, "constrained") if (gt, "constrained") in preds else (gt, modes[0])
        lines = ["", "## Enum agreement vs ground truth "
                 f"(`{gt_key[0]}` / {gt_key[1]})", "",
                 "| model | mode | fields compared | agreement % |", "|---|---|---|---|"]
        for (model, mode), tw_map in preds.items():
            if (model, mode) == gt_key:
                continue
            match = total = 0
            for tid, fields in tw_map.items():
                gt_fields = preds[gt_key].get(tid, {})
                for fld, val in fields.items():
                    if fld in gt_fields:
                        total += 1
                        match += 1 if val == gt_fields[fld] else 0
            if total:
                lines.append(f"| {model} | {mode} | {total} | {pct(match, total)} |")
        agreement_md = "\n".join(lines)

    # ---- report.md ----
    report = [
        "# Small-LLM enrichment eval",
        "",
        f"- tweets: **{len(tweets)}** (fixture `{os.path.relpath(args.fixture, HERE)}`)",
        f"- models: {', '.join(models)}",
        f"- modes: {', '.join(modes)}",
        f"- categories: {', '.join(cat.CATEGORIES.keys())} (6 calls/tweet)",
        "",
        "## Headline: JSON-valid & schema-match rate (higher = better)",
        "",
        "| model | mode | JSON-valid % | schema-match % | p50 ms | p95 ms |",
        "|---|---|---|---|---|---|",
    ]
    for (model, mode), a in sorted(agg.items()):
        report.append(f"| {model} | {mode} | {pct(a['json'], a['n'])} | "
                      f"{pct(a['schema'], a['n'])} | {p(a['lat'], 50)} | {p(a['lat'], 95)} |")

    report += ["", "## Schema-match by category (%)", "",
               "| model | mode | " + " | ".join(cat.CATEGORIES.keys()) + " |",
               "|---|---|" + "|".join(["---"] * len(cat.CATEGORIES)) + "|"]
    for (model, mode), a in sorted(agg.items()):
        cells = [str(pct(a["by_cat"][c]["schema"], a["by_cat"][c]["n"])) for c in cat.CATEGORIES]
        report.append(f"| {model} | {mode} | " + " | ".join(cells) + " |")

    if agreement_md:
        report.append(agreement_md)

    report += ["", "## Read this as",
               "- **constrained ≫ unconstrained on schema-match** confirms the fix for the "
               "production malformed-JSON failure is decoding constraints, not a bigger model.",
               "- **low schema-match on `rhetoric`/`threat`** (list-heavy) flags where small "
               "models still struggle — candidates for splitting further.",
               "- items/min printed above are single-stream; vLLM batching multiplies throughput.",
               ""]
    with open(os.path.join(out_dir, "report.md"), "w") as f:
        f.write("\n".join(report))

    print(f"[eval] wrote {out_dir}/report.md, summary.csv, results.jsonl")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
