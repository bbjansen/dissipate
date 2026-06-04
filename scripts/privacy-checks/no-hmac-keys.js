/* eslint-disable @typescript-eslint/no-require-imports -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
// scripts/privacy-checks/no-hmac-keys.js
// Fails CI if an HMAC key literal (hex string >= 32 chars) is hardcoded in production .ts source.
// Excludes test files and seed files — test data uses deterministic pseudonyms for reproducibility.
const { spawnSync } = require('child_process');
const result = spawnSync(
  'grep',
  [
    '-rE',
    '[0-9a-fA-F]{32,}',
    'src/',
    '--include=*.ts',
    '--exclude=*.test.ts',
    '--exclude-dir=seed',
    '-l',
  ],
  { encoding: 'utf8' }
);
if (result.stdout && result.stdout.trim().length > 0) {
  console.error('PRIVACY VIOLATION: potential hardcoded HMAC key found in production src/.');
  console.error('HMAC keys must be read from environment variables, never hardcoded.');
  console.error(result.stdout.trim());
  process.exit(1);
}
console.log('OK: no hardcoded HMAC key candidates found in production src/.');
process.exit(0);
