/* eslint-disable @typescript-eslint/no-require-imports -- TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md */
// scripts/privacy-checks/no-raw-embeddings.js
// Fails CI if any non-test .ts file passes dp_epsilon as null/undefined directly.
const { spawnSync } = require('child_process');
// Exclude test files (*.test.ts) — test assertions like WHERE dp_epsilon IS NULL are legitimate.
const result = spawnSync(
  'grep',
  [
    '-r',
    '-i',
    'dpEpsilon.*=.*null\\|dpEpsilon.*=.*undefined',
    'src/',
    '--include=*.ts',
    '--exclude=*.test.ts',
    '-l',
  ],
  { encoding: 'utf8' }
);
if (result.stdout && result.stdout.trim().length > 0) {
  console.error('PRIVACY VIOLATION: dp_epsilon set to null/undefined found in production src/.');
  console.error('Every embedding insert must carry a non-null dp_epsilon value.');
  console.error(result.stdout.trim());
  process.exit(1);
}
console.log('OK: no dp_epsilon null/undefined assignments found in production src/.');
process.exit(0);
