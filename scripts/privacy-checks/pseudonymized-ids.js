/* eslint-disable @typescript-eslint/no-require-imports -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
// scripts/privacy-checks/pseudonymized-ids.js
// Fails CI if any .ts file assigns a raw (non-HMAC) author identifier to platform_author_id.
const { spawnSync } = require('child_process');
const result = spawnSync(
  'grep',
  [
    '-r',
    '-i',
    'platform_author_id.*@\\|platform_author_id.*username',
    'src/',
    '--include=*.ts',
    '-l',
  ],
  { encoding: 'utf8' }
);
if (result.stdout && result.stdout.trim().length > 0) {
  console.error('PRIVACY VIOLATION: platform_author_id assigned a raw username/email in src/.');
  console.error('Author identifiers must be HMAC-SHA256 pseudonymised before storage.');
  console.error(result.stdout.trim());
  process.exit(1);
}
console.log('OK: no raw author identifiers assigned to platform_author_id in src/.');
process.exit(0);
