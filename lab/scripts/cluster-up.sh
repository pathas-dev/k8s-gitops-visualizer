#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAB_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CLUSTER_NAME="k8s-gitops-lab"
kubectl_lab=(kubectl --context "k3d-$CLUSTER_NAME")

for tool in docker k3d kubectl; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "[ERROR] '$tool' 이 필요합니다. 먼저 ./lab/scripts/install-tools.sh 를 실행하세요." >&2
    exit 1
  fi
done

if ! docker info >/dev/null 2>&1; then
  echo "[ERROR] Docker 데몬이 실행 중이 아닙니다. Docker Desktop을 먼저 켜주세요." >&2
  exit 1
fi

if k3d cluster list | awk 'NR>1 {print $1}' | grep -qx "$CLUSTER_NAME"; then
  echo "[INFO] 기존 클러스터 '$CLUSTER_NAME' 을 시작하고 kubeconfig를 갱신합니다."
  k3d cluster start "$CLUSTER_NAME"
  k3d kubeconfig merge "$CLUSTER_NAME" --kubeconfig-merge-default --kubeconfig-switch-context
else
  echo "[STEP 1] k3d 클러스터 생성 ($CLUSTER_NAME)..."
  k3d cluster create --config "$LAB_DIR/cluster/k3d-config.yaml"
fi

echo "[STEP 2] Argo CD 네임스페이스 및 최신 안정 매니페스트 설치..."
"${kubectl_lab[@]}" create namespace argocd --dry-run=client -o yaml | "${kubectl_lab[@]}" apply -f -
"${kubectl_lab[@]}" apply -n argocd --server-side --force-conflicts -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

echo "[STEP 3] Argo CD 핵심 컴포넌트 준비 대기..."
"${kubectl_lab[@]}" rollout status deployment/argocd-server -n argocd --timeout=180s
"${kubectl_lab[@]}" rollout status deployment/argocd-repo-server -n argocd --timeout=180s
"${kubectl_lab[@]}" rollout status statefulset/argocd-application-controller -n argocd --timeout=180s

echo ""
echo "=== 준비 완료 (웹페이지 없이 CLI로 제어 가능) ==="
echo "- 클러스터 확인: kubectl --context k3d-$CLUSTER_NAME get nodes"
echo "- Argo CD 상태: kubectl --context k3d-$CLUSTER_NAME -n argocd get pods"
if command -v k9s >/dev/null 2>&1; then
  echo "- TUI 모니터링: k9s --context k3d-$CLUSTER_NAME"
fi
