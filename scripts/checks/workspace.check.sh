#!/usr/bin/env bash
pnpm ls -r --depth 0 --json 2>&1 | grep -q '"@dissipate/domain"'      || exit 1
pnpm ls -r --depth 0 --json 2>&1 | grep -q '"@dissipate/queues"'      || exit 1
pnpm ls -r --depth 0 --json 2>&1 | grep -q '"@dissipate/crypto"'      || exit 1
pnpm ls -r --depth 0 --json 2>&1 | grep -q '"@dissipate/persistence"' || exit 1
echo "PASS: workspace packages linked"
