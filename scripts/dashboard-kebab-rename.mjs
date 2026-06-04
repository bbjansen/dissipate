#!/usr/bin/env node
/**
 * Dashboard kebab-case rename codemod.
 *
 * Drives off `pnpm lint` output to find every file flagged by
 * `unicorn/filename-case`, computes its rename target, rewrites every import
 * specifier that resolves to a renamed file (BEFORE moving so existsSync still
 * sees the original PascalCase path), then performs `git mv` so history is
 * preserved.
 *
 * Constraints:
 *   - Only touches files under apps/dashboard/.
 *   - Handles case-only renames on macOS via two-step git mv with a temp name.
 *   - Updates `from '...'`, `import('...')`, `require('...')`, `vi.mock(...)`,
 *     `jest.mock(...)` etc specifiers.
 *   - Uses execFileSync with arg arrays (no shell) for safety.
 */

import { readFileSync, writeFileSync, statSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DASHBOARD_SRC = join(ROOT, 'apps/dashboard/src');
const LINT_OUT = process.env.LINT_OUT || join(ROOT, '/tmp/full-lint.txt');

/** Parse the ESLint output and return a map oldAbsPath -> newAbsPath. */
function parseRenameMap() {
  const text = readFileSync(LINT_OUT, 'utf8');
  const lines = text.split('\n');
  let currentFile = null;
  const renames = new Map();
  const renameRe = /unicorn\/filename-case/;
  const targetRe = /Rename it to `([^`]+)`/;
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith('/') && (line.endsWith('.ts') || line.endsWith('.tsx'))) {
      currentFile = line.trim();
      continue;
    }
    if (renameRe.test(line) && currentFile) {
      const m = line.match(targetRe);
      if (!m) continue;
      const target = m[1];
      const dir = dirname(currentFile);
      const newAbs = join(dir, target);
      if (currentFile !== newAbs) renames.set(currentFile, newAbs);
    }
  }
  // Filter to dashboard only
  for (const key of [...renames.keys()]) {
    if (!key.startsWith(DASHBOARD_SRC)) renames.delete(key);
  }
  return renames;
}

/** Walk the dashboard source tree and return all .ts/.tsx files. */
function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue;
      walk(full, out);
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** Resolve an import specifier (relative or @/) to an absolute file path. */
function tryResolveImport(fromFile, spec) {
  if (!spec.startsWith('.') && !spec.startsWith('@/')) return null;
  let absBase;
  if (spec.startsWith('@/')) {
    absBase = join(DASHBOARD_SRC, spec.slice(2));
  } else {
    absBase = resolve(dirname(fromFile), spec);
  }
  const candidates = [
    absBase,
    `${absBase}.ts`,
    `${absBase}.tsx`,
    join(absBase, 'index.ts'),
    join(absBase, 'index.tsx'),
  ];
  for (const cand of candidates) {
    try {
      if (existsSync(cand) && statSync(cand).isFile()) return cand;
    } catch {
      // ignore stat errors — file does not exist or is not accessible
    }
  }
  return null;
}

/**
 * Build basename maps to allow rewriting specs that don't resolve to a file
 * (e.g. `vi.mock('./Foo', ...)`). For each old absolute path we expose its
 * old basename-without-ext and the new basename-without-ext.
 *
 * Collisions (two old files with the same basename-without-ext that map to
 * different new basenames) are detected and excluded so we don't make
 * ambiguous rewrites.
 */
function buildBasenameMap(renames) {
  const byBase = new Map();
  for (const [from, to] of renames) {
    const fromName = from.split('/').pop();
    const toName = to.split('/').pop();
    const fromBaseNoExt = fromName.replace(/\.(ts|tsx)$/, '');
    const toBaseNoExt = toName.replace(/\.(ts|tsx)$/, '');
    const ext = fromName.endsWith('.tsx') ? '.tsx' : '.ts';
    const prev = byBase.get(fromBaseNoExt);
    if (prev && prev.newBaseNoExt !== toBaseNoExt) {
      prev.collisions = true;
    } else if (!prev) {
      byBase.set(fromBaseNoExt, { newBaseNoExt: toBaseNoExt, ext, collisions: false });
    }
  }
  for (const [k, v] of byBase) if (v.collisions) byBase.delete(k);
  return byBase;
}

function rewriteImportSpecInFile(file, renames, basenameMap) {
  let src = readFileSync(file, 'utf8');
  let changed = false;
  const specRe =
    /(from\s+|import\s*\(\s*|require\s*\(\s*|vi\.(?:mock|doMock|unmock|importActual|importMock)\s*\(\s*|jest\.(?:mock|doMock|unmock|requireActual|requireMock)\s*\(\s*)(['"])([^'"\n]+)(\2)/g;
  src = src.replace(specRe, (full, prefix, q1, spec, q2) => {
    if (!spec.startsWith('.') && !spec.startsWith('@/')) return full;
    const hasExt = /\.(ts|tsx|js|jsx)$/.test(spec);
    const resolved = tryResolveImport(file, spec);
    if (resolved && renames.has(resolved)) {
      const newAbs = renames.get(resolved);
      let newSpec;
      if (spec.startsWith('@/')) {
        const rel = relative(DASHBOARD_SRC, newAbs).replace(/\\/g, '/');
        newSpec = `@/${rel}`;
      } else {
        const rel = relative(dirname(file), newAbs).replace(/\\/g, '/');
        newSpec = rel.startsWith('.') ? rel : `./${rel}`;
      }
      if (!hasExt) newSpec = newSpec.replace(/\.(ts|tsx)$/, '');
      if (newSpec === spec) return full;
      changed = true;
      return `${prefix}${q1}${newSpec}${q2}`;
    }
    // Fallback: basename-only rewrite for unresolved specs.
    const specNoExt = spec.replace(/\.(ts|tsx|js|jsx)$/, '');
    const baseNoExt = specNoExt.split('/').pop();
    const hit = basenameMap.get(baseNoExt);
    if (!hit) return full;
    if (baseNoExt === hit.newBaseNoExt) return full; // already kebab
    let newSpecNoExt;
    if (specNoExt.includes('/')) {
      const lastSlash = specNoExt.lastIndexOf('/');
      newSpecNoExt = `${specNoExt.slice(0, lastSlash)}/${hit.newBaseNoExt}`;
    } else {
      newSpecNoExt = hit.newBaseNoExt;
    }
    const finalSpec = hasExt ? `${newSpecNoExt}${hit.ext}` : newSpecNoExt;
    if (finalSpec === spec) return full;
    changed = true;
    return `${prefix}${q1}${finalSpec}${q2}`;
  });
  if (changed) writeFileSync(file, src);
  return changed;
}

function gitMv(from, to) {
  const sameCaseInsensitive = from.toLowerCase() === to.toLowerCase();
  if (sameCaseInsensitive && from !== to) {
    const tmp = `${to}.kebabtmp`;
    execFileSync('git', ['mv', from, tmp], { cwd: ROOT });
    execFileSync('git', ['mv', tmp, to], { cwd: ROOT });
  } else {
    execFileSync('git', ['mv', from, to], { cwd: ROOT });
  }
}

function main() {
  const renames = parseRenameMap();
  console.log(`Parsed ${renames.size} renames from lint output`);
  if (renames.size === 0) return;

  const basenameMap = buildBasenameMap(renames);
  console.log(`Basename map size (collision-free): ${basenameMap.size}`);

  // 1. Rewrite imports FIRST (so existsSync still sees the original paths).
  const allFiles = walk(DASHBOARD_SRC);
  let updated = 0;
  for (const file of allFiles) {
    if (rewriteImportSpecInFile(file, renames, basenameMap)) updated += 1;
  }
  console.log(`Updated imports in ${updated} files`);

  // 2. Now git mv every file. Sort longest path first for determinism.
  const ordered = [...renames.entries()].sort((a, b) => b[0].length - a[0].length);
  let moved = 0;
  for (const [from, to] of ordered) {
    if (!existsSync(from)) {
      console.warn(`SKIP missing: ${from}`);
      continue;
    }
    gitMv(from, to);
    moved += 1;
  }
  console.log(`Moved ${moved} files`);
}

main();
