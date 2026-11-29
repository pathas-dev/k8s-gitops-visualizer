# K8s · GitOps 3D Visualizer

로컬 터미널에서 **실제 Kubernetes(`k3d`) + GitOps(`Argo CD`)** 를 실습하고, 그 동작 원리와 클러스터 상태를 **세련된 3D 토폴로지 웹앱(Vercel 배포용)** 으로 시각화·리플레이하는 듀얼 모드 프로젝트입니다.

---

## 듀얼 모드 아키텍처

| 영역 | 경로 | 역할 | 동작 환경 |
|---|---|---|---|
| **3D Visualizer Web** | [`web/`](./web) | K8s 리소스 토폴로지, GitOps Sync/Drift/Self-Heal 루프 3D 시각화 | Vercel 배포 (시뮬레이션 + JSON 스냅샷 재생) |
| **Terminal-First Lab** | [`lab/`](./lab) | 터미널에서 `kubectl`과 `curl`로 실습하는 로컬 클러스터 | macOS 또는 Windows WSL 2 (`Docker` + `k3d` + `Argo CD`) |
| **Snapshot Export** | [`lab/scripts/export-snapshot.mjs`](./lab/scripts/export-snapshot.mjs) | 네임스페이스 리소스를 `web/`에서 열 수 있는 JSON으로 캡처 | 로컬 클러스터 → 브라우저에서 파일 열기 |

---

## 기술 스택 (2026년 11월 기준)

### Web 3D 시각화 (`web/`)
- **React** `19.3.1` + **TypeScript** `7.0.2` + **Vite** `8.4.0`
- **Three.js** `0.187.0` + **React Three Fiber** `9.8.2` + **Drei** `10.7.9`
- **Tailwind CSS** `4.3.5` (`@tailwindcss/vite`)
- **Zustand** `5.1.0` + **Lucide React** `1.82.0`

### 로컬 K8s · GitOps 실습 (`lab/`)
- 웹 가이드는 [Kubernetes](https://kubernetes.io/docs/), [Argo CD](https://argo-cd.readthedocs.io/en/stable/), [OpenGitOps](https://opengitops.dev/#principles) 공식 문서를 기준으로 설명합니다.
- 로컬 실습의 Kubernetes 버전은 k3d에 포함된 기본 k3s 이미지로 결정됩니다. 예를 들어 `k3d v5.9.0`의 기본 이미지는 `v1.35.5-k3s1`이며, 실행 중인 버전은 `kubectl version`으로 확인합니다.
- Argo CD는 공식 `stable` 설치 매니페스트를 사용하고 Kustomize는 `kubectl` 내장 버전을 사용합니다.

---

## 빠른 시작

[웹에서 처음 배우기](https://k8s-gitops-visualizer.vercel.app/#learn)를 열면 브라우저에서 요청 전송, Pod 복구, 복제본 변경, GitOps 동기화를 차례로 실습할 수 있습니다. [로컬 실습 가이드](./lab/README.md)는 같은 개념을 실제 클러스터에서 이어서 확인하는 과정입니다.

### 1. 3D 시각화 웹앱 실행 & Vercel 배포

Node.js 24와 pnpm 12를 준비하고 저장소 루트에서 실행합니다.

```bash
pnpm install --dir web --frozen-lockfile
pnpm dev
```

- 브라우저에서 `http://127.0.0.1:5173` 접속
- **시나리오 → 웹 서비스 구축**에서 Nginx가 웹과 API 요청을 분기하는 흐름과 PostgreSQL의 PVC 재사용을 확인할 수 있습니다. **시뮬레이션으로 복사**를 누르면 StatefulSet, Secret, PVC를 포함한 YAML을 편집하고 내보낼 수 있습니다.
- Nginx 공개 단계부터 **GET /**와 **GET /api/items**를 선택할 수 있습니다. 요청 경로의 EndpointSlice를 누르면 `ready`, `serving`, `terminating` 상태와 대상 Pod를 확인할 수 있습니다.
- **시나리오** 화면 상단의 **스냅샷 JSON 불러오기** 버튼으로 실제 클러스터의 한 시점을 2D 또는 3D로 볼 수 있습니다.
- Vercel 프로젝트의 Root Directory를 저장소 루트로 두면 [`vercel.json`](./vercel.json)의 설치·빌드 명령을 실행하고 `web/dist`를 배포합니다.

로컬에서 테스트와 프로덕션 빌드를 확인합니다.

```bash
node --test web/test/*.test.mjs
pnpm build
```

### 2. 로컬 터미널 실습 환경 (`lab/`)

브라우저의 [처음 배우기](https://k8s-gitops-visualizer.vercel.app/#learn)에서 **로컬 실습 준비물 → 실습 파일 만들기** 명령을 복사하면 저장소 접근 권한 없이도 실습을 시작할 수 있습니다. 아래 명령은 생성된 실습 폴더나 저장소 루트에서 실행합니다. 자세한 절차와 Windows 준비는 [`lab/README.md`](./lab/README.md)에 있습니다.

```bash
# 1) 빠진 도구 설치 (macOS는 k3d, Windows의 Ubuntu는 k3d와 kubectl)
./lab/scripts/install-tools.sh

# 2) k3d 클러스터 생성 및 클러스터에 Argo CD 설치
./lab/scripts/cluster-up.sh

# 3) 기본 웹앱 배포
kubectl --context k3d-k8s-gitops-lab create namespace demo-prod --dry-run=client -o yaml |
  kubectl --context k3d-k8s-gitops-lab apply -f -
kubectl --context k3d-k8s-gitops-lab apply -k lab/gitops/overlays/prod
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/demo-web --timeout=120s

# 4) 실제 리소스를 웹앱에서 열 JSON으로 추출
node lab/scripts/export-snapshot.mjs --context k3d-k8s-gitops-lab --namespace demo-prod --out lab/snapshots/live-prod.json
```
