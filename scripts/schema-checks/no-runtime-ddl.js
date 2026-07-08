/* eslint-disable @typescript-eslint/no-require-imports */
// scripts/schema-checks/no-runtime-ddl.js
//
// Fails CI if a worker/service mutates the database schema at runtime
// (CREATE TABLE / ALTER TABLE / ADD COLUMN / CREATE INDEX) instead of
// declaring it in a TypeORM entity + migration.
//
// Why: schema owned by whichever container boots first is non-deterministic
// and unauditable. TypeORM migrations (libs/persistence) are the single
// source of truth. See the 2026 monorepo audit.
//
// Excludes legitimate DDL homes: migration directories, test files, and
// conftest fixtures.
const { spawnSync } = require('child_process');

const result = spawnSync(
  'grep',
  [
    '-rnE',
    '-i',
    'CREATE +TABLE|ALTER +TABLE|ADD +COLUMN|CREATE +(UNIQUE +)?INDEX',
    'services/',
    '--include=*.py',
    '--include=*.ts',
    '--exclude=*.test.ts',
    '--exclude=*.spec.ts',
    '--exclude=conftest.py',
    '--exclude-dir=migrations',
    '--exclude-dir=tests',
    '--exclude-dir=__tests__',
    '--exclude-dir=node_modules',
    '--exclude-dir=.venv',
    '--exclude-dir=venv',
    '--exclude-dir=site-packages',
    '--exclude-dir=dist',
  ],
  { encoding: 'utf8' }
);

const hits = (result.stdout || '')
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean)
  // information_schema existence checks are SELECTs, not DDL — allow them.
  .filter((l) => !/information_schema/i.test(l));

if (hits.length > 0) {
  console.error('SCHEMA GUARD: runtime DDL found in services/ — move it into a TypeORM migration.');
  console.error('Schema must be declared in libs/persistence entities + migrations, not created');
  console.error('or altered at runtime by workers.\n');
  console.error(hits.join('\n'));
  process.exit(1);
}
console.log('OK: no runtime DDL (CREATE/ALTER TABLE, ADD COLUMN, CREATE INDEX) in services/.');
process.exit(0);
