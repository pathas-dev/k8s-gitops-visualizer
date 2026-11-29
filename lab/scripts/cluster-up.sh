#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAB_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CLUSTER_NAME="k8s-gitops-lab"
kubectl_lab=(kubectl --context "k3d-$CLUSTER_NAME")
WITH_GITOPS=false

for arg in "$@"; do
  case "$arg" in
    --with-gitops) WITH_GITOPS=true ;;
    *)
      echo "[ERROR] 알 수 없는 옵션입니다: $arg" >&2
      echo "사용법: $0 [--with-gitops]" >&2
      exit 1
      ;;
  esac
done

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
  if ! docker inspect "k3d-${CLUSTER_NAME}-serverlb" --format '{{json .HostConfig.PortBindings}}' 2>/dev/null | grep -q '30080'; then
    echo "[WARN] 기존 클러스터에 로컬 Git 서버용 30080 포트 매핑이 없습니다." >&2
    echo "       GitOps 실습을 진행하려면 ./lab/scripts/cluster-down.sh && ./lab/scripts/cluster-up.sh 로 클러스터를 재생성하세요." >&2
  fi
else
  echo "[STEP 1] k3d 클러스터 생성 ($CLUSTER_NAME)..."
  k3d cluster create --config "$LAB_DIR/cluster/k3d-config.yaml"
fi

echo "[STEP 2] 노드 Ready 상태 확인..."
"${kubectl_lab[@]}" wait --for=condition=Ready nodes --all --timeout=120s

echo "[STEP 3] 내장 Traefik Ingress 컨트롤러 준비 대기..."
"${kubectl_lab[@]}" -n kube-system wait --for=condition=Available deployment/traefik --timeout=120s || true

echo ""
echo "=== Kubernetes 기본 클러스터 준비 완료 ==="
echo "- 노드 확인: kubectl --context k3d-$CLUSTER_NAME get nodes"
echo "- 기본 웹앱 배포: kubectl --context k3d-$CLUSTER_NAME apply -k lab/gitops/overlays/prod"
echo "- GitOps(로컬 Git + Argo CD) 추가 설치: ./lab/scripts/gitops-up.sh"
if command -v k9s >/dev/null 2>&1; then
  echo "- TUI 모니터링: k9s --context k3d-$CLUSTER_NAME"
fi

if [[ "$WITH_GITOPS" == true ]]; then
  echo ""
  "$SCRIPT_DIR/gitops-up.sh"
fi
