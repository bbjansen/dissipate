/* eslint-disable @typescript-eslint/no-require-imports -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
// scripts/privacy-checks/no-raw-text.js
// Fails CI if any .ts file stores raw (un-hashed) text in a column named raw_text.
const { spawnSync } = require('child_process');
const result = spawnSync('grep', ['-r', 'raw_text\\s*=', 'src/', '--include=*.ts', '-l'], {
  encoding: 'utf8',
});
if (result.stdout && result.stdout.trim().length > 0) {
  console.error('PRIVACY VIOLATION: raw_text assignments found in TypeScript source.');
  console.error('All text must be hashed before storage. See privacy invariants.');
  console.error(result.stdout.trim());
  process.exit(1);
}
console.log('OK: no raw_text assignments found in src/.');
process.exit(0);
