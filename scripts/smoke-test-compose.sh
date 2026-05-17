#!/usr/bin/env bash
set -e
curl -sf http://localhost:3000/health || (echo "API health failed" && exit 1)
curl -sf http://localhost:3001/health || (echo "WS gateway health failed" && exit 1)
curl -sf http://localhost:4000/health || (echo "Dashboard health failed" && exit 1)
echo "PASS: all services healthy"
