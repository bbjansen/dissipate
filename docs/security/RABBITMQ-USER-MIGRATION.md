# RabbitMQ user split — runbook

Tracks the rollout from the legacy single `dissipate_dev` god-mode user
to fifteen per-service users with regex-scoped permissions.

This change closes audit findings **CRITICAL-11** (single god-mode user)
and **HIGH-24** (hardcoded RabbitMQ credentials across 8+ files).

## Goal state

| User                           | Reads                                    | Writes                                                                   | Configures                                            |
| ------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------- |
| `dissipate_api`                | (none)                                   | `ingest.raw`, `ingest.valid`, `dissipate.deletion`, `analysis.ready`     | (none)                                                |
| `dissipate_analysis_pipeline`  | `q.validate`, `q.dedup`, `q.trust_score` | `ingest.valid`, `analysis.ready`, `analysis.deep`, `alerts.trigger`, DLQ | (none)                                                |
| `dissipate_campaign_detection` | `q.dedup`                                | `alerts.trigger`, `analysis.deep`, DLQ                                   | `alerts.trigger`                                      |
| `dissipate_graph`              | `q.feature.graph`                        | `analysis.complete`, DLQ                                                 | `analysis.complete`                                   |
| `dissipate_temporal`           | `q.feature.temporal`                     | `analysis.complete`, DLQ                                                 | `analysis.complete`                                   |
| `dissipate_cognitive`          | `q.feature.cognitive`                    | `analysis.complete`, DLQ                                                 | `analysis.complete`                                   |
| `dissipate_clip`               | `q.feature.clip`                         | `analysis.complete`, DLQ                                                 | `analysis.complete`                                   |
| `dissipate_stego`              | `q.feature.stego`                        | `analysis.complete`, DLQ                                                 | `analysis.complete`                                   |
| `dissipate_ml_score`           | `q.feature.ml_score`                     | `analysis.complete`, `alerts.trigger`, `model.events`, DLQ               | `analysis.complete`, `alerts.trigger`, `model.events` |
| `dissipate_deep_analysis`      | `q.deep_analysis`                        | DLQ                                                                      | (none)                                                |
| `dissipate_radar`              | `q.radar.evaluate`                       | `push.deliver`, DLQ                                                      | `alerts.trigger`, `push.deliver`                      |
| `dissipate_shield`             | `q.alert.push`                           | `push.deliver`, DLQ                                                      | `push.deliver`                                        |
| `dissipate_push_notification`  | `q.push.deliver`                         | DLQ                                                                      | (none)                                                |
| `dissipate_data_collector`     | `q.graph.sync`                           | DLQ                                                                      | (none)                                                |
| `dissipate_websocket`          | `alerts.trigger`, `amq.gen-*`            | `amq.gen-*`, `ws.*`                                                      | `amq.gen-*`, `ws.*`                                   |

`dissipate_dev` keeps the `administrator` tag and `.*` on everything so
the management UI continues to work for human operators.

Configure permission is granted only on exchange names that the worker
already attempts to declare at start-up. No worker has configure on any
queue — those are defined declaratively in `definitions.json`.

## Rollout (zero-downtime)

The Python helper `shared.config.get_rabbitmq_url` and the TypeScript
helper `resolveRabbitmqUrl` each fall through to the legacy
`RABBITMQ_URL` when service-scoped vars are unset, so the migration is
strictly additive.

1.  **Provision** — apply the updated
    `infra/docker-compose/init/rabbitmq/definitions.json` (already
    contains the user list). For a running cluster:

    ```sh
    rabbitmqctl import_definitions /etc/rabbitmq/definitions.json
    ```

    Verify with `rabbitmqctl list_users` and
    `rabbitmqctl list_permissions -p dissipate`.

2.  **Set the per-service secrets** — populate the `RABBITMQ_<SERVICE>_USER`
    and `RABBITMQ_<SERVICE>_PASSWORD` env vars (or the equivalent
    `RABBITMQ_<SERVICE>_URL`) on each workload. The `.env.example`
    files list the defaults.

3.  **Roll restart** — bounce each worker. On boot it logs
    `worker.starting` with the resolved AMQP URL; check that the
    publisher line is gone for the legacy user.

4.  **Drain** — once every workload has been restarted and is publishing
    using its scoped credentials, **remove** `dissipate_dev` from
    workloads (it stays alive in RabbitMQ for the human admin UI).
    Re-deploy and verify there are no `denied permission` log lines.

5.  **Final hardening (post-migration)** — once stable for a release:
    - drop `RABBITMQ_URL` from `.env.example` and all docker-compose
      files (the fallback that allows the legacy credential),
    - rotate `dissipate_dev` to a strong password stored only in the
      operator vault.

## Rollback

Per-service users are additive; rolling back is a matter of reverting
the workload env vars to the legacy `RABBITMQ_URL` and re-deploying.
`dissipate_dev` retains full permissions throughout the rollout.

## Verification

- `rabbitmqctl list_user_permissions dissipate_graph` shows the read
  regex `^q\.feature\.graph$`.
- `rabbitmqctl list_consumers -p dissipate` lists every worker with
  its scoped user name in the `user` column.
- Attempting `basic.publish` on `ingest.raw` from `dissipate_graph`
  raises `ACCESS_REFUSED` (test command:
  `rabbitmqctl set_permissions -p dissipate dissipate_graph "" "" ""`
  → expect `not authorised` on the next publish attempt).
- After turning off `MQ_SIGNING_REQUIRED=false` and removing the
  signing key, every worker logs `signature_rejected` for new
  inbound traffic.

## HMAC signing dependency

Per-service users are necessary but not sufficient — RabbitMQ does not
verify the publisher identity on individual messages. The HMAC signing
layer (audit findings HIGH-25, HIGH-26) closes the remaining gap so a
compromised user with `write` permission can't forge messages from
another user's queue. See `services/worker-shared/signing.py` for the
contract and `MQ_SIGNING_KEY` / `MQ_SIGNING_KEYS_OLD` for the rotation
procedure.
