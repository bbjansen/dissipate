#!/usr/bin/env bash
# infra/scripts/apply-data-layer.sh
# Applies all data-layer manifests in dependency order.
# Prerequisites: namespaces created (apply-namespaces.sh), RabbitMQ operator installed.
# Idempotent: safe to re-run.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
K8S_DIR="${SCRIPT_DIR}/../k8s"

echo "=== Applying Kubernetes Secrets ==="
kubectl apply -f "${K8S_DIR}/secrets/postgres-credentials.yaml"
kubectl apply -f "${K8S_DIR}/secrets/redis-ephemeral-credentials.yaml"
kubectl apply -f "${K8S_DIR}/secrets/redis-auth-credentials.yaml"

echo ""
echo "=== Applying Data Layer Deployments ==="
kubectl apply -f "${K8S_DIR}/data/timescaledb-statefulset.yaml"
kubectl apply -f "${K8S_DIR}/data/pgbouncer-deployment.yaml"
kubectl apply -f "${K8S_DIR}/data/redis-ephemeral-deployment.yaml"
kubectl apply -f "${K8S_DIR}/data/redis-auth-deployment.yaml"
kubectl apply -f "${K8S_DIR}/data/rabbitmq-cluster.yaml"

echo ""
echo "=== Applying Network Policies ==="
kubectl apply -f "${K8S_DIR}/network-policies/data-ingress.yaml"
kubectl apply -f "${K8S_DIR}/network-policies/data-egress.yaml"
kubectl apply -f "${K8S_DIR}/network-policies/consumer-egress.yaml"

echo ""
echo "=== Waiting for rollouts ==="
kubectl rollout status statefulset/timescaledb -n dissipate-data --timeout=120s
kubectl rollout status deployment/pgbouncer -n dissipate-data --timeout=60s
kubectl rollout status deployment/redis-ephemeral -n dissipate-data --timeout=60s
kubectl rollout status deployment/redis-auth -n dissipate-data --timeout=60s
kubectl wait rabbitmqcluster dissipate-rabbitmq \
  -n dissipate-data \
  --for=condition=AllReplicasReady \
  --timeout=180s

echo ""
echo "=== Data layer status ==="
kubectl get all -n dissipate-data

echo ""
echo "Data layer apply complete."
