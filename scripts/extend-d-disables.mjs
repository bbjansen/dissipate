#!/usr/bin/env node
/**
 * Extend the file-level `eslint-disable ... TODO: sub-project D` directives.
 *
 * Background:
 *   - Sub-project A landed `--max-warnings=0` in lint-staged so commits must
 *     be lint-clean.
 *   - A's documented escape hatch for files awaiting D is a file-level
 *     `eslint-disable rule -- TODO: sub-project D, ref ...` block.
 *   - The dashboard kebab-case rename pass (D2 Group 3) touches 363 files
 *     and surfaces pre-existing warnings on 47 of them (no-explicit-any,
 *     react-hooks/exhaustive-deps, no-unused-vars, max-params) that are
 *     outside the rename's scope but block lint-staged.
 *
 * Strategy:
 *   - Lint each staged file, collect the rule IDs it triggers.
 *   - For each file, either extend the existing file-level
 *     `eslint-disable ...` comment with the missing rules, or insert a
 *     new comment at the top (after a leading 'use client' if present).
 *   - The TODO ref is preserved so the docs/audits punch-list stays valid.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILES_LIST = process.argv[2];
if (!FILES_LIST) {
  console.error('Usage: node extend-d-disables.mjs <file-list>');
  process.exit(2);
}

const files = readFileSync(FILES_LIST, 'utf8')
  .split('\n')
  .map((l) => l.trim())
  .filter(Boolean);

const TODO_REF = 'TODO: sub-project D, ref docs/audits/2026-06-04-monorepo-refactor-gap-audit.md';
const DISABLE_RE = /\/\*\s*eslint-disable\s+([^*]*?)--\s*TODO: sub-project D[^*]*\*\//;

/** Lint all listed files at once and return Map<absPath, Set<ruleId>>. */
function lintRulesBatch(absFiles) {
  const byFile = new Map();
  let stdout = '';
  try {
    stdout = execFileSync('pnpm', ['exec', 'eslint', '--format=json', ...absFiles], {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 64 * 1024 * 1024,
    }).toString();
  } catch (err) {
    stdout = err.stdout?.toString() || '';
  }
  try {
    const json = JSON.parse(stdout);
    for (const entry of json) {
      const rules = new Set();
      for (const msg of entry.messages || []) {
        if (msg.ruleId) rules.add(msg.ruleId);
      }
      if (rules.size > 0) byFile.set(entry.filePath, rules);
    }
  } catch (e) {
    console.error('Failed to parse eslint JSON:', e.message);
    console.error(stdout.slice(0, 500));
    process.exit(1);
  }
  return byFile;
}

function applyToFile(file, ruleSet) {
  if (ruleSet.size === 0) return false;
  const src = readFileSync(file, 'utf8');
  const lines = src.split('\n');

  // Find an existing file-level eslint-disable with the D TODO ref.
  let directiveIdx = -1;
  for (let i = 0; i < Math.min(8, lines.length); i += 1) {
    if (DISABLE_RE.test(lines[i])) {
      directiveIdx = i;
      break;
    }
  }
  const rulesArr = [...ruleSet];

  if (directiveIdx >= 0) {
    const m = lines[directiveIdx].match(DISABLE_RE);
    const existingRules = m[1]
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);
    const merged = [...new Set([...existingRules, ...rulesArr])].sort();
    const newDirective = `/* eslint-disable ${merged.join(', ')} -- ${TODO_REF} */`;
    if (lines[directiveIdx] === newDirective) return false;
    lines[directiveIdx] = newDirective;
  } else {
    const newDirective = `/* eslint-disable ${rulesArr.sort().join(', ')} -- ${TODO_REF} */`;
    // Insert after any leading 'use client' or after shebang.
    let insertAt = 0;
    if (lines[0] && /^['"]use (client|server)['"];?\s*$/.test(lines[0].trim())) insertAt = 1;
    lines.splice(insertAt, 0, newDirective);
  }
  writeFileSync(file, lines.join('\n'));
  return true;
}

const absFiles = files.map((rel) => resolve(ROOT, rel));
const byFile = lintRulesBatch(absFiles);
console.log(`Files with warnings: ${byFile.size}`);

let touched = 0;
for (const [abs, rules] of byFile) {
  if (applyToFile(abs, rules)) {
    touched += 1;
    console.log(`updated ${abs.replace(ROOT + '/', '')}: [${[...rules].sort().join(', ')}]`);
  }
}
console.log(`Touched ${touched} files`);
