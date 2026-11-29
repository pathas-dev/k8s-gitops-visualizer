#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAB_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CLUSTER_NAME="k8s-gitops-lab"
CONTEXT_NAME="k3d-$CLUSTER_NAME"
kubectl_lab=(kubectl --context "$CONTEXT_NAME")
GIT_REPO_URL="http://127.0.0.1:30080/git/demo-gitops.git"

for tool in docker k3d kubectl git curl; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "[ERROR] '$tool' 이 필요합니다. 먼저 도구를 설치한 뒤 다시 실행하세요." >&2
    exit 1
  fi
done

if ! docker info >/dev/null 2>&1; then
  echo "[ERROR] Docker 데몬이 실행 중이 아닙니다. Docker Desktop을 먼저 켜주세요." >&2
  exit 1
fi

if ! k3d cluster list | awk 'NR>1 {print $1}' | grep -qx "$CLUSTER_NAME"; then
  echo "[ERROR] '$CLUSTER_NAME' 클러스터가 없습니다. 먼저 ./lab/scripts/cluster-up.sh 를 실행하세요." >&2
  exit 1
fi

if ! "${kubectl_lab[@]}" get nodes >/dev/null 2>&1; then
  echo "[ERROR] kubeconfig 컨텍스트 '$CONTEXT_NAME' 에 연결할 수 없습니다. ./lab/scripts/cluster-up.sh 를 먼저 실행하세요." >&2
  exit 1
fi

if ! docker inspect "k3d-${CLUSTER_NAME}-serverlb" --format '{{json .HostConfig.PortBindings}}' 2>/dev/null | grep -q '30080'; then
  echo "[ERROR] 현재 클러스터에 로컬 Git 서버용 30080 포트 매핑이 없습니다." >&2
  echo "        ./lab/scripts/cluster-down.sh && ./lab/scripts/cluster-up.sh 실행 후 다시 시도하세요." >&2
  exit 1
fi

echo "[STEP 1] 로컬 Git Smart HTTP 서버 배포 (namespace: local-git)..."
"${kubectl_lab[@]}" apply -f "$LAB_DIR/gitops/local-git/git-server.yaml"
"${kubectl_lab[@]}" -n local-git rollout status deployment/git-server --timeout=180s

echo "[STEP 2] 로컬 Git 서버 HTTP 응답 확인 및 초기 매니페스트 시드..."
curl -fsS --max-time 5 --retry 12 --retry-all-errors --retry-delay 1 --retry-max-time 30 \
  "${GIT_REPO_URL}/info/refs?service=git-upload-pack" >/dev/null

if git ls-remote --heads "$GIT_REPO_URL" main | grep -q 'refs/heads/main'; then
  echo "[INFO] 로컬 Git 저장소에 이미 main 브랜치가 존재합니다. 기존 커밋을 유지합니다."
else
  seed_dir="$(mktemp -d)"
  trap 'rm -rf -- "$seed_dir"' EXIT
  mkdir -p "$seed_dir/lab/gitops"
  cp -R "$LAB_DIR/gitops/base" "$seed_dir/lab/gitops/"
  cp -R "$LAB_DIR/gitops/overlays" "$seed_dir/lab/gitops/"
  (
    cd "$seed_dir"
    git init -b main >/dev/null
    git add lab/gitops/base lab/gitops/overlays
    git -c user.name="K8s Lab" -c user.email="lab@localhost" commit -m "Initial lab manifests" >/dev/null
    git remote add origin "$GIT_REPO_URL"
    git push -u origin main
  )
fi

echo "[STEP 3] Argo CD 네임스페이스 생성 및 공식 안정 매니페스트 설치..."
"${kubectl_lab[@]}" create namespace argocd --dry-run=client -o yaml | "${kubectl_lab[@]}" apply -f -
"${kubectl_lab[@]}" apply -n argocd --server-side --force-conflicts -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml

echo "[STEP 4] Argo CD Git 폴링 주기를 15초로 단축(실습용)..."
"${kubectl_lab[@]}" -n argocd patch configmap argocd-cm --type merge -p '{"data":{"timeout.reconciliation":"15s"}}'

echo "[STEP 5] Argo CD 핵심 컴포넌트 준비 대기..."
"${kubectl_lab[@]}" rollout status deployment/argocd-server -n argocd --timeout=180s
"${kubectl_lab[@]}" rollout status deployment/argocd-repo-server -n argocd --timeout=180s
"${kubectl_lab[@]}" rollout status statefulset/argocd-application-controller -n argocd --timeout=180s

echo ""
echo "=== GitOps 실습 환경 준비 완료 ==="
echo "- 로컬 Git 원격 저장소: $GIT_REPO_URL"
echo "- Argo CD Application 등록: kubectl --context $CONTEXT_NAME apply -f lab/gitops/argocd/application-prod.yaml"
echo "- 클론해서 직접 커밋·푸시하기: git clone $GIT_REPO_URL ~/k8s-gitops-repo"
