# Dissipate Browser Extension

A social media analysis extension that collects anonymised observations from X (Twitter) feeds, evaluates accounts against configurable filter rules, and surfaces bot-score badges and coordination alerts using server-computed ML scores. All data is pseudonymised with a per-installation HMAC key before leaving the device.

## Prerequisites

- **Node 20+**
- **pnpm 10+** (workspace managed from repository root)

## Install

Run from the repository root (this installs the entire workspace including the extension):

```bash
pnpm install
```

## Development

Start the Vite dev build in watch mode (auto-rebuilds on file changes):

```bash
pnpm -C extension dev
```

## Build

Produce the production distributable under `extension/dist/`:

```bash
pnpm -C extension build
```

## Test

Run all unit tests with Vitest:

```bash
pnpm -C extension test
```

Run once without the watcher:

```bash
pnpm -C extension test --run
```

## Lint

Run ESLint (import boundaries, filename conventions, raw `chrome.storage` guard):

```bash
pnpm -C extension lint
```

## Load unpacked in a browser

### Chrome / Chromium

1. Navigate to `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select the `extension/dist/` directory

### Firefox

1. Navigate to `about:debugging`
2. Click **This Firefox** in the left sidebar
3. Click **Load Temporary Add-on…**
4. Select `extension/dist/manifest.json`

> Firefox loads the add-on temporarily — it is removed when the browser closes. Use the `manifest.firefox.json` variant when building a Firefox-specific distribution.
