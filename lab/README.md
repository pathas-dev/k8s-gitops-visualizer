# 로컬 Kubernetes · GitOps 실습 가이드 (터미널 전용)

터미널에서 `kubectl`과 `curl`로 Kubernetes와 GitOps 핵심 원리를 실습합니다. 리소스 상태를 터미널 UI로 둘러보고 싶다면 `k9s`를 선택해서 사용할 수 있습니다.

[브라우저 입문 과정](https://k8s-gitops-visualizer.vercel.app/#learn)과 같은 순서(클러스터 띄우기 → 웹 요청 → 자가치유 → YAML 선언 → 로컬 Git 서버 + Argo CD)로 내 컴퓨터에서 직접 따라 할 수 있습니다. 기본 앱은 `traefik/whoami` 공개 이미지를 사용합니다.

---

## 1단계: 도구 준비와 k3d 기본 클러스터 띄우기

| 도구 | 실습에서 하는 일 | 준비 방법 |
| --- | --- | --- |
| Docker Desktop | Kubernetes 노드를 담을 컨테이너를 실행합니다. | 실습 전에 실행합니다. |
| `k3d` | Docker 안에 경량 Kubernetes(k3s) 3노드 클러스터를 만듭니다. | 없으면 `install-tools.sh`가 설치합니다. |
| `kubectl` | 클러스터에 앱을 배포하고 상태를 조회합니다. | 없으면 `install-tools.sh`가 설치합니다. |
| `curl` | 웹앱으로 HTTP 요청을 보내고 응답을 확인합니다. | macOS 기본 도구입니다. |
| `git` | 4단계 로컬 Git 서버에 커밋·푸시할 때 사용합니다. | macOS/Ubuntu 기본 또는 패키지 설치 |
| Kustomize | 공통 YAML에 prod와 preview 설정 차이를 반영합니다. | `kubectl apply -k`에 내장되어 있습니다. |
| Argo CD + Local Git | 클러스터 안 로컬 Git 저장소와 동기화합니다. | 4단계 `gitops-up.sh`가 설치합니다. |

### macOS 준비

[Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/)을 실행한 뒤 도구 상태를 확인합니다. `k3d`나 `kubectl`이 없으면 [Homebrew](https://brew.sh/)를 통해 설치 스크립트가 자동으로 준비합니다.

```bash
docker info --format 'Docker Server {{.ServerVersion}}'
kubectl version --client
if command -v k3d >/dev/null 2>&1; then k3d version; else brew --version; fi
git --version
```

<a id="windows"></a>

### Windows 준비 (WSL 2 + Ubuntu)

1. 관리자 PowerShell에서 Ubuntu를 설치합니다. [Microsoft WSL 설치 안내](https://learn.microsoft.com/ko-kr/windows/wsl/install)
   ```powershell
   wsl --install -d Ubuntu
   ```
2. PowerShell에서 `wsl -l -v`로 `VERSION`이 `2`인지 확인합니다.
3. [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/) → Settings → Resources → WSL Integration에서 Ubuntu를 켭니다.
4. Ubuntu 터미널에서 필수 도구를 준비합니다.
   ```bash
   sudo apt update && sudo apt install -y curl ca-certificates git
   docker info --format 'Docker Server {{.ServerVersion}}'
   ```

### k3d 클러스터 생성 (포트 80 웹 + 포트 30080 로컬 Git 노출)

호스트의 포트 `80`과 `30080`을 비워 두고 저장소 루트에서 실행하세요. (기존에 구버전 설정으로 `k8s-gitops-lab`을 만들었다면 `./lab/scripts/cluster-down.sh` 후 다시 만드세요.)

```bash
./lab/scripts/install-tools.sh &&
./lab/scripts/cluster-up.sh

# 노드 3개(server-0, agent-0, agent-1) Ready 확인
kubectl --context k3d-k8s-gitops-lab get nodes
```

한 번에 Argo CD와 로컬 Git 서버까지 모두 설치하려면 `./lab/scripts/cluster-up.sh --with-gitops`를 사용할 수도 있습니다.

---

<a id="kubernetes"></a>

## 2단계: Kubernetes 기본기 & 자가치유 실습 (Kustomize)

Argo CD를 연결하기 전에 먼저 Kustomize 오버레이로 `demo-prod` 네임스페이스에 앱을 띄워봅니다.

```bash
kubectl --context k3d-k8s-gitops-lab create namespace demo-prod --dry-run=client -o yaml | kubectl --context k3d-k8s-gitops-lab apply -f -
kubectl --context k3d-k8s-gitops-lab apply -k lab/gitops/overlays/prod
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/demo-web --timeout=120s
kubectl --context k3d-k8s-gitops-lab -n demo-prod get all,ingress
```

1. **트래픽 분산 확인 (`curl`)**
   ```bash
   for i in 1 2 3 4; do
     curl -fsS --resolve prod.localhost:80:127.0.0.1 http://prod.localhost/ | grep '^Hostname:'
   done
   ```
2. **Pod 삭제 후 복제본 복구 관찰**
   ```bash
   pod="$(kubectl --context k3d-k8s-gitops-lab -n demo-prod get pods -l app=demo-web -o jsonpath='{.items[0].metadata.name}')" &&
   test -n "$pod" &&
   kubectl --context k3d-k8s-gitops-lab -n demo-prod delete pod "$pod" &&
   kubectl --context k3d-k8s-gitops-lab -n demo-prod get pods -l app=demo-web -w
   ```
   관찰을 마치면 `Ctrl+C`를 누르고 이벤트 로그를 확인합니다.
   ```bash
   kubectl --context k3d-k8s-gitops-lab -n demo-prod get events --sort-by=.lastTimestamp | tail -n 10
   ```
3. **YAML에서 원하는 복제본 수 변경 (`2 → 3 → 2`)**
   ```bash
   cat <<'EOF' > lab/gitops/overlays/prod/patch-replicas.yaml
   apiVersion: apps/v1
   kind: Deployment
   metadata:
     name: demo-web
   spec:
     replicas: 3
   EOF
   kubectl --context k3d-k8s-gitops-lab apply -k lab/gitops/overlays/prod
   kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/demo-web --timeout=120s
   kubectl --context k3d-k8s-gitops-lab -n demo-prod get deployment demo-web
   ```
   확인 후 다음 단계를 위해 `replicas: 2`로 되돌리고 다시 `apply -k` 하세요.

<a id="image-rollout"></a>

### 롤링 업데이트 & 롤백 체험

```bash
kubectl --context k3d-k8s-gitops-lab -n demo-prod set image deployment/demo-web web=traefik/whoami:v1.11.0 &&
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/demo-web --timeout=120s &&
kubectl --context k3d-k8s-gitops-lab -n demo-prod get pods -l app=demo-web -o custom-columns='POD:.metadata.name,IMAGE:.spec.containers[0].image,DELETING:.metadata.deletionTimestamp'
```

잘못된 태그(`traefik/whoami:broken-tag`)를 넣으면 기존 정상 Pod가 보호되며 롤아웃이 정지합니다. `rollout undo`로 되돌립니다.

```bash
kubectl --context k3d-k8s-gitops-lab -n demo-prod set image deployment/demo-web web=traefik/whoami:broken-tag
sleep 5
kubectl --context k3d-k8s-gitops-lab -n demo-prod get pods -l app=demo-web
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout undo deployment/demo-web
```

<a id="config-fault"></a>

### ConfigMap 오류 & 복구 체험

```bash
kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/experiments/config-fault/configmap-bad.yaml -f lab/gitops/experiments/config-fault/deployment.yaml
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout restart deployment/demo-web
kubectl --context k3d-k8s-gitops-lab -n demo-prod get pods -l app=demo-web

# 정상 설정으로 복구
kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/experiments/config-fault/configmap-good.yaml
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout restart deployment/demo-web
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/demo-web --timeout=120s
```

<a id="preview"></a>

## 3단계: Preview 환경(Kustomize 오버레이) 체험

```bash
kubectl --context k3d-k8s-gitops-lab create namespace demo-preview --dry-run=client -o yaml | kubectl --context k3d-k8s-gitops-lab apply -f -
kubectl --context k3d-k8s-gitops-lab apply -k lab/gitops/overlays/preview
kubectl --context k3d-k8s-gitops-lab -n demo-preview rollout status deployment/demo-web --timeout=120s
curl -fsS --max-time 5 --retry 8 --retry-all-errors --retry-delay 1 --retry-max-time 12 --resolve preview.localhost:80:127.0.0.1 http://preview.localhost/

# 확인 후 정리
kubectl --context k3d-k8s-gitops-lab delete -k lab/gitops/overlays/preview --ignore-not-found
kubectl --context k3d-k8s-gitops-lab delete namespace demo-preview --ignore-not-found
```

---

<a id="gitops"></a>

## 4단계: 로컬 Git 서버 & Argo CD 자동 복구·배포

GitHub 원격 저장소를 따로 만들지 않아도, `gitops-up.sh`가 클러스터 안에 로컬 Git Smart HTTP 서버(`http://127.0.0.1:30080/git/demo-gitops.git`)와 Argo CD(폴링 15초)를 함께 띄웁니다.

1. **로컬 Git 서버 + Argo CD 설치 및 Application 등록**
   ```bash
   ./lab/scripts/gitops-up.sh
   kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/argocd/application-prod.yaml
   kubectl --context k3d-k8s-gitops-lab -n argocd get application demo-prod -w
   ```
   `Synced`와 `Healthy`가 되면 `Ctrl+C`로 종료합니다.
2. **수동 변경(Drift) 시 Argo CD Self-Heal 확인**
   ```bash
   kubectl --context k3d-k8s-gitops-lab -n demo-prod scale deployment/demo-web --replicas=4 &&
   kubectl --context k3d-k8s-gitops-lab -n demo-prod get deployment demo-web -w
   ```
   잠시 뒤 Argo CD가 다시 `2/2`로 되돌립니다.
3. **로컬 Git 저장소에 직접 커밋 & 푸시하여 배포하기**
   ```bash
   rm -rf "$HOME/k8s-gitops-repo"
   git clone http://127.0.0.1:30080/git/demo-gitops.git "$HOME/k8s-gitops-repo"
   cat <<'EOF' > "$HOME/k8s-gitops-repo/lab/gitops/overlays/prod/patch-replicas.yaml"
   apiVersion: apps/v1
   kind: Deployment
   metadata:
     name: demo-web
   spec:
     replicas: 3
   EOF
   git -C "$HOME/k8s-gitops-repo" add lab/gitops/overlays/prod/patch-replicas.yaml
   git -C "$HOME/k8s-gitops-repo" -c user.name="Lab Learner" -c user.email="learner@lab.local" commit -m "Scale demo-web to 3 replicas"
   git -C "$HOME/k8s-gitops-repo" push origin main

   kubectl --context k3d-k8s-gitops-lab -n argocd annotate application demo-prod argocd.argoproj.io/refresh=hard --overwrite
   kubectl --context k3d-k8s-gitops-lab -n demo-prod get deployment demo-web -w
   ```
   `3/3`이 된 것을 본 뒤 `git -C "$HOME/k8s-gitops-repo" -c user.name="Lab Learner" -c user.email="learner@lab.local" revert HEAD --no-edit && git -C "$HOME/k8s-gitops-repo" push origin main`으로 2개로 되돌립니다.

---

<a id="hpa"></a>

## 5단계: HPA 오토스케일링 & Canary 배포 체험

### HPA 오토스케일링 (`lab/gitops/experiments/hpa.yaml`)
Argo CD `selfHeal`이 켜져 있으면 `Application`을 잠시 삭제한 뒤 테스트하세요.

```bash
kubectl --context k3d-k8s-gitops-lab -n argocd delete application demo-prod --ignore-not-found
kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/experiments/hpa.yaml
kubectl --context k3d-k8s-gitops-lab -n demo-prod run load-gen --rm -i --restart=Never --image=busybox:1.37 -- \
  /bin/sh -c 'end=$(($(date +%s)+35)); while [ $(date +%s) -lt $end ]; do wget -q -O- http://demo-web-svc >/dev/null; done'
kubectl --context k3d-k8s-gitops-lab -n demo-prod top pods
kubectl --context k3d-k8s-gitops-lab -n demo-prod get hpa,pods
```

<a id="canary"></a>

### Canary 점진 배포 (`lab/gitops/experiments/canary/`)

```bash
kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/experiments/canary/canary-10.yaml
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/demo-web-canary --timeout=120s
for i in 1 2 3 4 5 6 7 8 9 10; do
  curl -fsS --resolve canary.localhost:80:127.0.0.1 http://canary.localhost/ | grep '^Name:'
done

# 50/50 승격 후 100% 전환
kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/experiments/canary/canary-50.yaml
kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/experiments/canary/canary-100.yaml
kubectl --context k3d-k8s-gitops-lab -n demo-prod delete deploy/demo-web-canary svc/demo-web-canary --ignore-not-found
```

---

<a id="web-stack"></a>

## 6단계: 웹 서비스 4계층 풀스택 & 스냅샷 내보내기

PostgreSQL(StatefulSet + PVC) → PostgREST(Deployment) → Nginx(ConfigMap) → Ingress 전체 스택을 단계별로 적용합니다.

```bash
kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/experiments/web-stack/01-foundation.yaml
kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/experiments/web-stack/02-database.yaml
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status statefulset/db --timeout=180s
kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/experiments/web-stack/03-application.yaml
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/backend deployment/frontend --timeout=120s
kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/experiments/web-stack/04-edge.yaml
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/nginx --timeout=120s
curl -fsS --resolve web.localhost:80:127.0.0.1 http://web.localhost/api/items
```

실제 클러스터 상태를 웹앱 **시나리오 → 스냅샷**으로 내보내기:

```bash
node lab/scripts/export-snapshot.mjs --context k3d-k8s-gitops-lab --namespace demo-prod --out lab/snapshots/live-prod.json
```

실습이 끝나면 클러스터를 정리할 수 있습니다.

```bash
./lab/scripts/cluster-down.sh
```
