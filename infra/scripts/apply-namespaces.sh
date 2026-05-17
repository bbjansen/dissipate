#!/usr/bin/env bash
# infra/scripts/apply-namespaces.sh
# Creates all 6 dissipate namespaces with default-deny network policies.
# Idempotent: safe to re-run.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NS_DIR="${SCRIPT_DIR}/../k8s/namespaces"

echo "Applying namespace manifests..."
kubectl apply -f "${NS_DIR}/dissipate-ingestion.yaml"
kubectl apply -f "${NS_DIR}/dissipate-workers.yaml"
kubectl apply -f "${NS_DIR}/dissipate-api.yaml"
kubectl apply -f "${NS_DIR}/dissipate-data.yaml"
kubectl apply -f "${NS_DIR}/dissipate-ml.yaml"
kubectl apply -f "${NS_DIR}/dissipate-observability.yaml"

echo ""
echo "Verifying namespaces..."
kubectl get namespaces | grep dissipate

echo ""
echo "Verifying default-deny policies..."
kubectl get networkpolicy -A | grep default-deny-all
