#!/usr/bin/env bash
set -euo pipefail

echo "=== 로컬 K8s · GitOps 실습 도구 점검 ==="
for tool in docker kubectl brew; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "[ERROR] '$tool' 이 설치되어 있지 않습니다." >&2
    exit 1
  fi
done

echo "Docker : $(docker --version)"
echo "kubectl: $(kubectl version --client --output=yaml | awk '/gitVersion:/ {print $2}')"

echo ""
echo "=== Homebrew로 실습 필수 도구 설치 (k3d, helm, argocd, k9s) ==="
brew install k3d helm argocd k9s

echo ""
echo "=== 설치 완료 버전 확인 ==="
k3d version
helm version --short
argocd version --client --short
k9s version --short
