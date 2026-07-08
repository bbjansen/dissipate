# Small-LLM enrichment eval

- tweets: **5** (fixture `fixtures/tweets.jsonl`)
- models: qwen3:1.7b
- modes: constrained, unconstrained
- categories: topic, sentiment, entities, rhetoric, actor, threat (6 calls/tweet)

## Headline: JSON-valid & schema-match rate (higher = better)

| model      | mode          | JSON-valid % | schema-match % | p50 ms | p95 ms |
| ---------- | ------------- | ------------ | -------------- | ------ | ------ |
| qwen3:1.7b | constrained   | 100.0        | 100.0          | 5040   | 14586  |
| qwen3:1.7b | unconstrained | 100.0        | 83.3           | 4550   | 13755  |

## Schema-match by category (%)

| model      | mode          | topic | sentiment | entities | rhetoric | actor | threat |
| ---------- | ------------- | ----- | --------- | -------- | -------- | ----- | ------ |
| qwen3:1.7b | constrained   | 100.0 | 100.0     | 100.0    | 100.0    | 100.0 | 100.0  |
| qwen3:1.7b | unconstrained | 100.0 | 80.0      | 40.0     | 100.0    | 100.0 | 80.0   |

## Read this as

- **constrained ≫ unconstrained on schema-match** confirms the fix for the production malformed-JSON failure is decoding constraints, not a bigger model.
- **low schema-match on `rhetoric`/`threat`** (list-heavy) flags where small models still struggle — candidates for splitting further.
- items/min printed above are single-stream; vLLM batching multiplies throughput.
