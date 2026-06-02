# HMAC Key Rotation

Audit Finding #10. The HMAC-SHA256 signing key used for collector and
observation messages MUST be rotated on a regular cadence to bound the blast
radius of a key compromise.

## Cadence

- **Routine rotation:** every **90 days** (calendar-quarter aligned).
- **Emergency rotation:** within **24 hours** of any of:
  - Confirmed or suspected leak of an active key.
  - Departure of personnel who held production secret access.
  - Detection of unauthorised access to the secret store.

## Key model

The HMAC keyring is two-tier:

| Variable             | Purpose                                                 |
| -------------------- | ------------------------------------------------------- |
| `HMAC_KEY_ACTIVE`    | The signing key. Every new HMAC is produced with it.    |
| `HMAC_KEY_PREVIOUS`  | Comma-separated list of keys accepted at verify time.   |

Verification accepts a signature if it matches `HMAC_KEY_ACTIVE` **or** any
key in `HMAC_KEY_PREVIOUS`. Comparisons are constant-time per candidate via
`crypto.timingSafeEqual`. See `libs/crypto/src/hmac-keyring.ts`.

## Procedure (routine)

1. Run `scripts/security/rotate-hmac-key.sh --keep 3` from a workstation with
   access to your secret store. The script:
   - Generates a fresh 32-byte key via `openssl rand -hex 32`.
   - Prepends the current `HMAC_KEY_ACTIVE` to `HMAC_KEY_PREVIOUS` (capped at
     3 entries).
   - Prints the new env block to stdout (or writes to `--write FILE`).
2. Apply the printed `HMAC_KEY_ACTIVE` and `HMAC_KEY_PREVIOUS` values to your
   secret store (Kubernetes Secret, Vault, Doppler, AWS Secrets Manager, ...).
3. Roll the API deployment: `kubectl rollout restart deploy/api`.
4. Verify post-rotation:
   - Observation submissions signed with the OLD key continue to verify
     (legacy traffic must succeed during the cutover window).
   - New submissions signed with the NEW key verify.
5. Add a calendar reminder 90 days out and record the rotation event.

## Procedure (emergency)

1. Run the same script with `--keep 0` to drop ALL previous keys immediately.
2. Apply and redeploy as in steps 2–3 above.
3. Notify all collectors via the extension update channel: any client that
   has not refreshed its session key will need to re-sign and resubmit.
4. Trigger GDPR Art. 33 breach notification process if the compromised key
   could have enabled re-identification of pseudonymized records.

## Monitoring

- Emit `hmac_verify_total{result, key_index}` (planned, OBS work-stream).
  An uptick in `result=fail` immediately after rotation indicates clients
  signing with the dropped key.
- Alert if `hmac_verify_total{result=fail}` exceeds the 30-day P99 baseline
  by 5x for more than 5 minutes.

## Threat model

The keyring defends against **key compromise within a window**: if the active
key leaks today, an attacker has up to 90 days of validity unless emergency
rotation occurs. The previous-key retention window (default ~90 days of two
prior keys) means historical signatures remain verifiable but only via the
previous-list, never used for signing.

See ADR-006 for the broader threat model and the pseudonymization story.
