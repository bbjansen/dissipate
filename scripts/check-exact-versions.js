#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS pre-commit script intentionally dep-free; node:fs/node:path stay as require() */
/**
 * Enforces PACKAGE-JSON-STANDARDS.md: no version-range specifiers in
 * dependencies / devDependencies / peerDependencies / optionalDependencies.
 *
 * Invoked by lint-staged on every staged package.json. Receives the staged
 * file paths as command-line arguments.
 *
 * Allowed:
 *   - exact semver: "1.2.3", "1.2.3-rc.1", "1.2.3+build"
 *   - pnpm workspace protocol: "workspace:*", "workspace:^", "workspace:~"
 *   - git/file/url protocols (allowed because they are exact pointers):
 *       git+ssh://..., git+https://..., file:..., http(s)://...
 *
 * Forbidden:
 *   - caret/tilde: ^1.2.3, ~1.2.3
 *   - comparators: >=1, <=2, >1, <2
 *   - hyphen ranges: "1.0.0 - 2.0.0"
 *   - wildcards: *, x, 1.x, 1.2.x, "" (empty)
 *
 * Exit codes:
 *   0 — no violations
 *   1 — one or more violations (prints a structured report)
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

const RANGE_PATTERNS = [
  { name: 'caret', test: (v) => v.startsWith('^') },
  { name: 'tilde', test: (v) => v.startsWith('~') },
  { name: 'gte', test: (v) => v.startsWith('>=') },
  { name: 'lte', test: (v) => v.startsWith('<=') },
  { name: 'gt', test: (v) => /^>[^=]/.test(v) },
  { name: 'lt', test: (v) => /^<[^=]/.test(v) },
  { name: 'hyphen-range', test: (v) => / - /.test(v) },
  { name: 'wildcard', test: (v) => v === '*' || v === '' || /^\d+\.x/.test(v) || /\.x$/.test(v) },
  { name: 'or-range', test: (v) => / \|\| /.test(v) },
];

function isAllowedProtocol(value) {
  if (value.startsWith('workspace:')) return true;
  if (value.startsWith('file:')) return true;
  if (value.startsWith('link:')) return true;
  if (value.startsWith('git+')) return true;
  if (value.startsWith('git://')) return true;
  if (value.startsWith('http://')) return true;
  if (value.startsWith('https://')) return true;
  if (value.startsWith('npm:')) return true;
  return false;
}

function checkVersion(value) {
  if (typeof value !== 'string') return null;
  if (isAllowedProtocol(value)) return null;
  for (const { name, test } of RANGE_PATTERNS) {
    if (test(value)) return name;
  }
  return null;
}

function checkFile(filePath) {
  const violations = [];
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    return [{ field: '<read-error>', name: filePath, value: err.message, kind: 'read-error' }];
  }
  let pkg;
  try {
    pkg = JSON.parse(raw);
  } catch (err) {
    return [{ field: '<parse-error>', name: filePath, value: err.message, kind: 'parse-error' }];
  }
  for (const field of FIELDS) {
    const deps = pkg[field];
    if (!deps || typeof deps !== 'object') continue;
    for (const [name, value] of Object.entries(deps)) {
      const kind = checkVersion(value);
      if (kind) violations.push({ field, name, value, kind });
    }
  }
  return violations;
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    // No files passed — nothing to check.
    process.exit(0);
  }
  let totalViolations = 0;
  for (const file of args) {
    const abs = path.isAbsolute(file) ? file : path.resolve(process.cwd(), file);
    const v = checkFile(abs);
    if (v.length === 0) continue;
    totalViolations += v.length;
    process.stderr.write(`\n${path.relative(process.cwd(), abs)}: ${v.length} violation(s)\n`);
    for (const { field, name, value, kind } of v) {
      process.stderr.write(`  - ${field}.${name} = "${value}"  [${kind}]\n`);
    }
  }
  if (totalViolations > 0) {
    process.stderr.write(
      `\nFAILED: package.json version-range violations detected.\n` +
        `Per PACKAGE-JSON-STANDARDS.md, use exact versions only.\n` +
        `Install with: pnpm add -E <pkg>@<exact-version>\n`
    );
    process.exit(1);
  }
  process.exit(0);
}

main();
