#!/usr/bin/env bash
# Remove o cluster kind 'oficina' e o "RDS local" (use --volumes para apagar também os dados do banco).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
docker compose -f "$ROOT/k8s/local-db/docker-compose.yml" down "${@}"
kind delete cluster --name oficina
