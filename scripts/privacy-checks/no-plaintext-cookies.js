/* eslint-disable @typescript-eslint/no-require-imports -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
// scripts/privacy-checks/no-plaintext-cookies.js
// Fails CI if any tracked file looks like a plaintext browser-cookie jar.
// Triggered by 2026-05-21 audit CRITICAL #12 — cookie files were committed
// world-readable and contained live X auth tokens.
//
// Heuristic: a tracked file inside */cookies/*, or matching cookies-*.json,
// is presumed to be a real cookie jar and fails the check unconditionally.
// Test fixtures should live under */fixtures/cookies/ and are NOT scanned.
const { spawnSync } = require('child_process');

const tracked = spawnSync('git', ['ls-files'], { encoding: 'utf8' });
if (tracked.status !== 0) {
  console.error('git ls-files failed:', tracked.stderr);
  process.exit(2);
}

const lines = tracked.stdout.split('\n').filter(Boolean);
const offenders = lines.filter((p) => {
  if (/fixtures\//.test(p)) return false; // test fixtures allowed
  if (/(^|\/)cookies\//.test(p)) return true; // any file under */cookies/
  if (/(^|\/)cookies-[^/]+\.json$/.test(p)) return true; // cookies-foo.json
  if (/(^|\/)[^/]+\.cookies\.json$/.test(p)) return true; // foo.cookies.json
  return false;
});

if (offenders.length > 0) {
  console.error('PRIVACY VIOLATION: cookie jar(s) tracked in git:');
  offenders.forEach((p) => console.error('  ' + p));
  console.error(
    'Cookie files must be gitignored. See docs/security/SECRET-ROTATION-2026-05-21.md.'
  );
  process.exit(1);
}
console.log('OK: no plaintext cookie jars tracked.');
process.exit(0);
