#!/usr/bin/env bash
# infra/scripts/install-rabbitmq-operator.sh
# Installs RabbitMQ Cluster Operator into the cluster.
# Idempotent: safe to re-run.

set -euo pipefail

OPERATOR_VERSION="v2.9.0"

echo "Installing RabbitMQ Cluster Operator ${OPERATOR_VERSION}..."
kubectl apply -f "https://github.com/rabbitmq/cluster-operator/releases/download/${OPERATOR_VERSION}/cluster-operator.yml"

echo "Waiting for operator deployment..."
kubectl rollout status deployment/rabbitmq-cluster-operator \
  -n rabbitmq-system \
  --timeout=120s

echo "Verifying CRD registered..."
kubectl get crd rabbitmqclusters.rabbitmq.com

echo "RabbitMQ Cluster Operator ready."
