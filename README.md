# K8s · GitOps 3D Visualizer

로컬 터미널에서 **실제 Kubernetes(`k3d`) + GitOps(`Argo CD`)** 를 실습하고, 그 동작 원리와 클러스터 상태를 **세련된 3D 토폴로지 웹앱(Vercel 배포용)** 으로 시각화·리플레이하는 듀얼 모드 프로젝트입니다.

---

## 듀얼 모드 아키텍처

| 영역 | 경로 | 역할 | 동작 환경 |
|---|---|---|---|
| **3D Visualizer Web** | [`web/`](./web) | K8s 리소스 토폴로지, GitOps Sync/Drift/Self-Heal 루프 3D 시각화 | Vercel 배포 (시뮬레이션 + JSON 스냅샷 재생) |
| **Terminal-First Lab** | [`lab/`](./lab) | 웹 UI 없이 CLI(`kubectl`, `argocd`, `k9s`, `curl`)로 실습하는 로컬 클러스터 | 로컬 macOS (`Docker` + `k3d` + `Argo CD`) |
| **Live Snapshot Bridge** | [`lab/scripts/export-snapshot.mjs`](./lab/scripts/export-snapshot.mjs) | 실제 클러스터 상태를 `web/`이 읽을 수 있는 JSON 시나리오로 내보내기 | 로컬 클러스터 → 웹앱 업로드 |

---

## 최신 기술 스택 (2026년 11월 기준)

### Web 3D 시각화 (`web/`)
- **React** `19.3.1` + **TypeScript** `7.0.2` + **Vite** `8.4.0`
- **Three.js** `0.187.0` + **React Three Fiber** `9.8.2` + **Drei** `10.7.9`
- **Tailwind CSS** `4.3.5` (`@tailwindcss/vite`)
- **Zustand** `5.1.0` + **Lucide React** `1.82.0`

### 로컬 K8s · GitOps 실습 (`lab/`)
- **Kubernetes** `v1.37` 라인 (k3s 기반 `k3d v5.9.0`)
- **Argo CD** `v3.6.x` / **Kustomize** `v5.8.1` (kubectl 내장)
- **Helm** `v4.3.x` / **K9s** `v0.51.0`

---

## 빠른 시작

### 1. 3D 시각화 웹앱 실행 & Vercel 배포

```bash
pnpm install --dir web
pnpm dev
```

- 브라우저에서 `http://127.0.0.1:5173` 접속
- 상단 **스냅샷 JSON 불러오기** 버튼으로 `lab/scripts/export-snapshot.mjs`가 생성한 실제 클러스터 스냅샷을 3D 공간에 띄울 수 있습니다.
- Vercel 배포 시 루트의 [`vercel.json`](./vercel.json) 이 `web/`을 자동으로 빌드·배포합니다.

### 2. 로컬 터미널 실습 환경 (`lab/`)

자세한 단계별 실습 가이드는 [`lab/README.md`](./lab/README.md) 를 참고하세요.

```bash
# 1) 필요 도구 설치 (k3d, helm, argocd, k9s)
./lab/scripts/install-tools.sh

# 2) k3d 클러스터 + Argo CD CLI 부트스트랩
./lab/scripts/cluster-up.sh

# 3) 현재 클러스터 상태를 3D 웹앱용 시나리오 JSON으로 추출
pnpm lab:export -- --namespace demo-prod --out lab/snapshots/live-prod.json
```
