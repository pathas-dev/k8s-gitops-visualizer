#!/usr/bin/env bash
set -euo pipefail

CLUSTER_NAME="k8s-gitops-lab"

if ! command -v k3d >/dev/null 2>&1; then
  echo "[ERROR] k3d 가 설치되어 있지 않습니다." >&2
  exit 1
fi

if k3d cluster list | awk 'NR>1 {print $1}' | grep -qx "$CLUSTER_NAME"; then
  echo "[INFO] k3d 클러스터 '$CLUSTER_NAME' 삭제 중..."
  k3d cluster delete "$CLUSTER_NAME"
  echo "[DONE] 삭제 완료."
else
  echo "[INFO] 삭제할 클러스터('$CLUSTER_NAME')가 없습니다."
fi
