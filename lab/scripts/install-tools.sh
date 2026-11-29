#!/usr/bin/env bash
set -euo pipefail

require_tools() {
  local tool
  for tool in "$@"; do
    if ! command -v "$tool" >/dev/null 2>&1; then
      echo "[ERROR] '$tool' 이 설치되어 있지 않습니다." >&2
      exit 1
    fi
  done
}

install_linux_tools() (
  require_tools curl sha256sum
  local arch download_dir k3d_asset k3d_url k3s_minor kubectl_version kubectl_url
  local installer=(install)
  if (( EUID != 0 )); then
    require_tools sudo
    installer=(sudo install)
  fi

  case "$(uname -m)" in
    x86_64) arch=amd64 ;;
    aarch64|arm64) arch=arm64 ;;
    *) echo "[ERROR] Linux 실습은 amd64와 arm64를 지원합니다." >&2; exit 1 ;;
  esac

  download_dir=$(mktemp -d)
  trap 'rm -rf -- "$download_dir"' EXIT
  cd "$download_dir"

  if ! command -v k3d >/dev/null 2>&1; then
    k3d_asset="k3d-linux-$arch"
    k3d_url=https://github.com/k3d-io/k3d/releases/download/v5.9.0
    curl -fsSLo "$k3d_asset" "$k3d_url/$k3d_asset"
    curl -fsSLo checksums.txt "$k3d_url/checksums.txt"
    awk -v asset="$k3d_asset" '$2 == "_dist/" asset { print $1 "  " asset }' checksums.txt | sha256sum -c -
    "${installer[@]}" -m 0755 "$k3d_asset" /usr/local/bin/k3d
  fi

  if ! command -v kubectl >/dev/null 2>&1; then
    k3s_minor=$(k3d version | sed -nE 's/^k3s version v([0-9]+\.[0-9]+)\..*/\1/p')
    if [[ -z "$k3s_minor" ]]; then
      echo "[ERROR] k3d에서 k3s 버전을 확인할 수 없습니다." >&2
      exit 1
    fi
    kubectl_version=$(curl -fsSL "https://dl.k8s.io/release/stable-$k3s_minor.txt")
    kubectl_url="https://dl.k8s.io/release/$kubectl_version/bin/linux/$arch/kubectl"
    curl -fsSLo kubectl "$kubectl_url"
    curl -fsSLo kubectl.sha256 "$kubectl_url.sha256"
    printf '%s  kubectl\n' "$(cat kubectl.sha256)" | sha256sum -c -
    "${installer[@]}" -m 0755 kubectl /usr/local/bin/kubectl
  fi
)

echo "=== 로컬 K8s · GitOps 실습 도구 점검 ==="
require_tools docker

case "$(uname -s)" in
  Darwin)
    if ! command -v kubectl >/dev/null 2>&1; then
      require_tools brew
      brew install kubernetes-cli
    fi
    if ! command -v k3d >/dev/null 2>&1; then
      require_tools brew
      brew install k3d
    fi
    ;;
  Linux)
    if ! command -v k3d >/dev/null 2>&1 || ! command -v kubectl >/dev/null 2>&1; then
      install_linux_tools
    fi
    ;;
  *) echo "[ERROR] macOS나 Linux 터미널에서 실행하세요. Windows에서는 WSL 2의 Ubuntu를 사용하세요." >&2; exit 1 ;;
esac

echo "=== 설치 완료 버전 확인 ==="
docker --version
k3d version
kubectl version --client
if command -v git >/dev/null 2>&1; then
  git --version
else
  echo "[INFO] git이 설치되어 있지 않습니다. GitOps(Argo CD) 단계 전에 git을 설치하세요."
fi
