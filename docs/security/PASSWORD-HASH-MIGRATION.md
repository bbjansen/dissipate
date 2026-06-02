# Password Hash Migration to OWASP scrypt Parameters

Audit Finding #11. The project previously used scrypt with `N=16384, r=8, p=1`
which is **below** the OWASP minimum (`N=131072, r=8, p=1, dkLen=64`). This
document specifies the migration to OWASP-compliant parameters with no user
disruption.

## Target parameters

```
scrypt(N=131072, r=8, p=1, dkLen=64)
```

Source: OWASP Password Storage Cheat Sheet (2024), "Scrypt" section. With
these parameters a single verification takes ~100 ms on modern server CPUs
and ~96 MiB of memory per concurrent verification — within the budget of the
NestJS request-handling tier.

## Storage format

PHC-style single-line ASCII:

```
scrypt$N=131072,r=8,p=1,dkLen=64$<salt-b64url>$<hash-b64url>
```

The parameter set is encoded INSIDE the stored hash so verification of
existing weaker hashes continues to work — the parser reads the embedded `N`
and re-derives at the SAME cost as when the hash was stored.

## Migration strategy: opportunistic upgrade on login

1. **Existing hashes remain valid.** They are stored as
   `scrypt$N=16384,r=...,p=...,...$...` and verify as before.
2. **On successful login**, `verifyPassword` returns `{ ok: true, needsRehash:
   true }` whenever the stored params are below the OWASP floor.
3. **AuthService.login** detects `needsRehash` and rehashes the plaintext (it
   has the plaintext in scope because verification just succeeded) at the new
   parameters, then writes the new hash via
   `AccountAuthRepository.updatePasswordHash`.
4. **Failures during rehash are non-fatal**: the user is still authenticated.
   The next login attempt retries the upgrade. A WARN log entry is emitted so
   ops can detect persistent rehash failures (full disk, broken repo, ...).

This is consistent with how mature password stacks (Django, Discourse, etc.)
handle hashing upgrades and avoids forcing a password reset on every user.

## Forced upgrade (optional)

If the security team wants to retire the weak hashes by a deadline:

1. Run a one-off job that flags accounts whose `password_hash` parses to
   `N < 131072` and have not logged in for > 60 days.
2. Send a reset email and set the account to "password expired" state so the
   next login forces a reset.
3. Track progress with a Grafana panel on
   `count(distinct accounts) by password_hash_owasp_compliant`.

## Operational notes

- Node's `crypto.scrypt` enforces a `maxmem` limit (default 32 MiB). The
  helper sets `maxmem` to `256 * N * r` so the OWASP parameters fit.
- Concurrency: a process serving 100 r/s of logins at 100 ms each saturates
  10 CPU cores. Size the API tier accordingly or rate-limit `/v1/auth/login`
  at the gateway.

## Code references

- `libs/crypto/src/password.ts` — `hashPassword`, `verifyPassword`,
  `needsRehash`, `OWASP_SCRYPT_PARAMS`.
- `apps/api/src/app/modules/auth/auth.service.ts` — opportunistic rehash in
  `AuthService.login`.
