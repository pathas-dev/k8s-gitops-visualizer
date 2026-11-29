# 로컬 Kubernetes · GitOps 실습 가이드 (터미널 전용)

터미널에서 `kubectl`과 `curl`로 Kubernetes와 GitOps 핵심 원리를 실습합니다. 리소스 상태를 터미널 UI로 둘러보고 싶다면 `k9s`를 선택해서 사용할 수 있습니다.

[브라우저 입문 과정](https://k8s-gitops-visualizer.vercel.app/#learn)에서 보낸 웹 요청, Pod 교체, 복제본 수 변경을 실제 클러스터에서 다시 관찰할 수 있습니다. 여기서는 `traefik/whoami` 공개 이미지를 사용합니다. 응답의 `Hostname`으로 어느 Pod가 응답했는지 확인합니다.

---

## 1단계: 도구 설치 및 클러스터 부트스트랩

| 도구 | 실습에서 하는 일 | 준비 방법 |
| --- | --- | --- |
| Docker Desktop | Kubernetes 노드를 담을 컨테이너를 실행합니다. | 실습 전에 실행합니다. |
| `k3d` | Docker 안에 경량 Kubernetes 배포판인 k3s를 띄워 실습 클러스터를 만들고 정리합니다. | 없으면 `install-tools.sh`가 설치합니다. |
| `kubectl` | 클러스터에 앱을 배포하고 상태를 조회합니다. | macOS에서 미리 준비합니다. Ubuntu에서는 없을 때 스크립트가 설치합니다. |
| `curl` | 웹앱으로 HTTP 요청을 보내고 응답을 확인합니다. | macOS 기본 도구입니다. Ubuntu에서는 아래 명령으로 준비합니다. |
| Homebrew | macOS용 패키지 관리자입니다. | macOS에서 스크립트로 `k3d`를 설치할 때 사용합니다. |
| Kustomize | 공통 YAML에 prod와 preview의 설정 차이를 반영합니다. | `kubectl apply -k`에 내장되어 있습니다. |
| Argo CD | Git에 저장한 배포 설정을 클러스터에 반영합니다. | `cluster-up.sh`가 클러스터 안에 설치합니다. |
| Git | 실습에서 배포 설정의 변경을 기록하고 원격 저장소에 올립니다. | 4단계에서 GitOps 동기화를 실습할 때 사용합니다. |
| Node.js | 클러스터 상태를 JSON 스냅샷으로 내보내는 스크립트를 실행합니다. | 5단계에서 스냅샷을 만들 때 사용합니다. |

### macOS 준비

[Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/)을 실행하고 [kubectl](https://kubernetes.io/docs/tasks/tools/install-kubectl-macos/)을 준비합니다. `k3d`가 없다면 설치 스크립트에서 쓸 [Homebrew](https://brew.sh/)도 준비합니다. 아래 명령으로 도구를 확인합니다.

```bash
if command -v k3d >/dev/null 2>&1; then k3d version; else brew --version; fi
docker info --format 'Docker Server {{.ServerVersion}}'
kubectl version --client
curl --version
```

`Docker Server` 버전은 Docker 엔진이 실행 중이라는 뜻입니다. mise로 `k3d`를 설치했다면 `mise exec k3d@5.9.0 -- bash`로 연 셸에서 아래 실습 명령을 실행할 수 있습니다.

<a id="windows"></a>

### Windows 준비 (WSL 2 + Ubuntu)

1. WSL 2는 Windows에서 Linux 실습 환경을 실행합니다. 관리자 PowerShell에서 Ubuntu를 설치합니다. 재시작 안내가 나오면 재부팅하고 Ubuntu를 열어 Linux 사용자 이름과 비밀번호를 설정합니다. [Microsoft WSL 설치 안내](https://learn.microsoft.com/ko-kr/windows/wsl/install)

   ```powershell
   wsl --install -d Ubuntu
   ```

2. PowerShell에서 `wsl -l -v`를 실행해 Ubuntu의 `VERSION`이 `2`인지 확인합니다. `1`이면 `wsl --set-version Ubuntu 2`를 실행합니다. 목록의 배포판 이름이 다르면 그 이름을 사용하세요.
3. [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/)를 실행하고 Settings → General에서 WSL 2 엔진을 사용합니다. Resources → WSL Integration에서 Ubuntu를 켜고 적용합니다. 이 메뉴가 보이지 않으면 Linux 컨테이너 모드로 전환하세요. [Docker의 WSL 연동 안내](https://docs.docker.com/desktop/features/wsl/)
4. Ubuntu 터미널에서 `curl`과 HTTPS 접속에 필요한 CA 인증서 묶음을 준비합니다. `docker info`에 서버 버전이 표시되면 Docker Desktop과 연결된 상태입니다.

   ```bash
   sudo apt update && sudo apt install -y curl ca-certificates
   docker info --format 'Docker Server {{.ServerVersion}}'
   ```

실습 파일 생성, 설치 스크립트, `kubectl` 명령은 Ubuntu 터미널에서 실행합니다. Ubuntu에서 `prod.localhost`나 `preview.localhost`에 연결이 안 되면, 해당 요청을 Windows PowerShell에서 실행해 Docker Desktop이 Windows에 공개한 포트로 접속합니다.

```powershell
curl.exe -fsS --resolve prod.localhost:80:127.0.0.1 http://prod.localhost/
curl.exe -fsS --resolve preview.localhost:80:127.0.0.1 http://preview.localhost/
```

### 공통 실습 클러스터 만들기

[브라우저 입문 과정](https://k8s-gitops-visualizer.vercel.app/#learn)의 **로컬 실습 준비물 → 실습 파일 만들기**에서 복사한 명령을 터미널에 붙여넣으세요. 홈 디렉터리에 새 실습 폴더가 만들어지고 현재 터미널이 그 폴더로 이동합니다. **필요한 파일만 복사**에서는 설치 스크립트나 YAML을 하나씩 선택해 표시된 경로에 저장할 수 있습니다.

`ls lab/scripts`로 설치 스크립트가 있는지 확인한 뒤 같은 폴더에서 아래 명령을 실행합니다.

```bash
# 1) 빠진 도구 설치 (macOS는 k3d, Ubuntu는 k3d와 kubectl)
./lab/scripts/install-tools.sh

# 2) k3d 클러스터(server 1 + agent 2) 생성 및 Argo CD 설치
./lab/scripts/cluster-up.sh

# 실습 클러스터로 연결됐는지 확인
kubectl --context k3d-k8s-gitops-lab get nodes
```

현재 컨텍스트는 `k3d-k8s-gitops-lab`이고 노드는 세 개입니다. 상태가 `Ready`가 되면 다음 단계로 넘어갑니다. `k3d version`은 기본 k3s 이미지를, `kubectl version`은 현재 서버와 클라이언트의 버전을 보여줍니다. `kubectl`과 API 서버를 한 마이너 버전 이내로 맞추세요.

클러스터는 호스트 포트 80, 443, 5050을 사용합니다. 실행 전에 해당 포트를 사용 중인 프로세스가 있는지 확인하세요.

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

Deployment가 목표 복제본 수와 Pod 템플릿을 관리하고, ReplicaSet이 그 수에 맞게 Pod를 생성하거나 삭제합니다. Service는 같은 네임스페이스에서 라벨이 일치하는 Pod를 백엔드로 선택합니다. Pod의 주소와 준비 상태는 EndpointSlice에서 확인할 수 있습니다.

1. **트래픽 분산 확인 (웹 없이 `curl`로 확인)**
   ```bash
   for i in {1..6}; do
     curl -fsS --resolve prod.localhost:80:127.0.0.1 http://prod.localhost/ | grep '^Hostname:'
   done
   ```
   응답에서 두 Pod의 이름이 보일 수 있습니다. 요청마다 분배 비율은 달라질 수 있습니다.
2. **Pod 삭제 후 복제본 복구 관찰**
   ```bash
   # 한쪽 터미널에서 새 요청의 HTTP 응답 상태 관찰
   while true; do
     curl -sS --max-time 2 --resolve prod.localhost:80:127.0.0.1 -o /dev/null -w "%{http_code}\n" http://prod.localhost/
     sleep 0.3
   done

   # 다른 터미널에서 Pod 1개 삭제
   pod="$(kubectl --context k3d-k8s-gitops-lab -n demo-prod get pods -l app=demo-web -o jsonpath='{.items[0].metadata.name}')" &&
   test -n "$pod" &&
   kubectl --context k3d-k8s-gitops-lab -n demo-prod delete pod "$pod"
   ```
   ReplicaSet이 새 Pod를 생성하고 Deployment가 가용 복제본 두 개를 회복합니다. `kubectl --context k3d-k8s-gitops-lab -n demo-prod get events -w`로 확인하세요.
   모니터링 명령은 `Ctrl+C`로 종료합니다.
3. **YAML에서 원하는 복제본 수 변경**
   `lab/gitops/overlays/prod/patch-replicas.yaml`의 `replicas`를 `2`에서 `3`으로 바꾸고 적용합니다.

   ```bash
   kubectl --context k3d-k8s-gitops-lab apply -k lab/gitops/overlays/prod
   kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/demo-web --timeout=120s
   kubectl --context k3d-k8s-gitops-lab -n demo-prod get deployment demo-web
   ```

   복제본이 `3/3`으로 준비되는 것을 확인합니다. 다음 실험에 앞서 파일의 값을 `2`로 돌리고 위 명령을 다시 실행합니다.

<a id="image-rollout"></a>

### 이미지와 태그 체험

`traefik/whoami:v1.10`에서 `traefik/whoami`는 Docker Hub의 이미지 이름이고 `v1.10`은 태그입니다. 이미지는 앱을 실행하는 데 필요한 파일을 담고, 컨테이너는 그 이미지를 실행한 것입니다. 아래 명령으로 같은 앱을 Docker에서도 실행할 수 있습니다.

```bash
docker run --rm -p 127.0.0.1:18080:80 traefik/whoami:v1.10
```

다른 터미널에서 `curl -fsS http://127.0.0.1:18080/`를 실행합니다. 응답을 확인한 뒤 처음 터미널에서 `Ctrl+C`를 누르면 컨테이너가 정리됩니다.

Kubernetes에서는 기본 웹앱을 배포한 뒤 Argo CD Application을 연결하기 전에 태그를 바꿔 보세요. Deployment가 새 이미지로 Pod를 교체하므로 출력에서 Pod 이름과 이미지가 바뀝니다.

```bash
kubectl --context k3d-k8s-gitops-lab -n demo-prod set image deployment/demo-web web=traefik/whoami:v1.11.0 &&
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/demo-web --timeout=120s &&
kubectl --context k3d-k8s-gitops-lab -n demo-prod get pods -l app=demo-web -o custom-columns='POD:.metadata.name,IMAGE:.spec.containers[0].image,DELETING:.metadata.deletionTimestamp'
```

관찰을 마치면 다음 명령으로 원래 이미지를 복원하세요.

```bash
kubectl --context k3d-k8s-gitops-lab -n demo-prod set image deployment/demo-web web=traefik/whoami:v1.10 &&
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/demo-web --timeout=120s
```

---

### 네트워크 흐름 비교

- **외부 → Pod** 요청은 호스트 80에서 k3d 로드밸런서를 거쳐 Traefik에 도착합니다. Traefik은 Host와 경로에 맞는 Ingress 규칙에서 `demo-web-svc:80`을 찾고, 기본 설정에서는 Service의 Ready 백엔드 Pod에 직접 연결합니다. `--resolve`로 로컬 주소를 지정해 Host 매칭을 확인할 수 있습니다.
  ```bash
  curl -fsS --max-time 5 --retry 8 --retry-all-errors --retry-delay 1 --retry-max-time 12 --resolve prod.localhost:80:127.0.0.1 http://prod.localhost/
  ```
- **Pod → 내부 Service**를 호출하면 클러스터 DNS가 `demo-web-svc`를 ClusterIP로 해석합니다. Service 데이터 플레인이 EndpointSlice의 백엔드를 선택하고, 이름이 `http`인 Pod 포트 80으로 연결합니다.
  ```bash
  kubectl --context k3d-k8s-gitops-lab -n demo-prod run netcheck-internal --rm -i --restart=Never --image=busybox:1.37 -- wget -qO- http://demo-web-svc
  kubectl --context k3d-k8s-gitops-lab -n demo-prod get endpointslice -l kubernetes.io/service-name=demo-web-svc
  ```
- **Pod → 외부**로 연결할 때는 도메인의 DNS를 조회한 뒤 CNI와 노드 라우팅을 거칩니다. 출발지 IP와 NAT 적용 여부는 네트워크 구성에 따라 달라집니다.
  ```bash
  kubectl --context k3d-k8s-gitops-lab -n demo-prod run netcheck-egress --rm -i --restart=Never --image=curlimages/curl:8.17.0 -- curl -fsS --max-time 15 https://example.com/
  ```

<a id="preview"></a>

## 3단계: Preview 환경(Kustomize 오버레이) 체험

```bash
kubectl --context k3d-k8s-gitops-lab create namespace demo-preview --dry-run=client -o yaml | kubectl --context k3d-k8s-gitops-lab apply -f -
kubectl --context k3d-k8s-gitops-lab apply -k lab/gitops/overlays/preview
kubectl --context k3d-k8s-gitops-lab -n demo-preview rollout status deployment/demo-web --timeout=120s
curl -fsS --max-time 5 --retry 8 --retry-all-errors --retry-delay 1 --retry-max-time 12 --resolve preview.localhost:80:127.0.0.1 http://preview.localhost/
```

같은 `base/`를 공유하면서 네임스페이스와 HTTP 호스트를 나눕니다. Pod가 Ready가 된 뒤에도 Traefik이 새 경로를 반영하는 데 잠깐 걸릴 수 있어 요청을 재시도합니다. 네임스페이스 간 통신 제한이 필요하면 네트워크 플러그인이 지원하는 NetworkPolicy를 별도로 적용합니다.

---

<a id="gitops"></a>

## 4단계: Git으로 배포하고 Argo CD 자동 복구 확인

1. [Git](https://git-scm.com/install)을 설치하고 본인 계정에 빈 원격 저장소를 만듭니다. 브라우저에서 만든 실습 폴더라면 아래 예시의 원격 URL을 본인 저장소 주소로 바꿔 실행하세요.

   ```bash
   git init -b main
   git add lab/gitops/base lab/gitops/overlays
   git commit -m 'Add lab deployment manifests'
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
   git push -u origin main
   ```

   기존 작업 폴더를 사용한다면 배포 매니페스트를 본인이 관리하는 원격 저장소에 올리세요. `lab/gitops/argocd/application-prod.yaml`의 `repoURL`에는 그 저장소 주소를 입력합니다. `targetRevision: HEAD`는 원격 기본 브랜치를 가리킵니다. 다른 브랜치를 쓰려면 `targetRevision`에 해당 이름을 적습니다. 비공개 저장소라면 Argo CD에도 읽기 자격 증명을 등록합니다.
2. Argo CD Application을 적용합니다.
   ```bash
   kubectl --context k3d-k8s-gitops-lab apply -f lab/gitops/argocd/application-prod.yaml
   kubectl --context k3d-k8s-gitops-lab -n argocd get application demo-prod -w
   ```
   `SYNC STATUS`가 `Synced`, `HEALTH STATUS`가 `Healthy`에 도달하면 `Ctrl+C`로 관찰을 마칩니다. `Synced`는 Argo CD가 관리하는 리소스의 설정이 Git과 일치한다는 뜻이고, `Healthy`는 그 리소스의 상태 평가 결과입니다. 2단계의 `curl` 명령으로 요청이 Pod에 도착하는지 확인합니다.
3. **Drift 실험**: Application이 `Synced`와 `Healthy`가 되면 수동으로 레플리카를 4로 늘립니다.
   ```bash
   kubectl --context k3d-k8s-gitops-lab -n demo-prod scale deployment/demo-web --replicas=4
   kubectl --context k3d-k8s-gitops-lab -n demo-prod get deployment demo-web -w
   ```
   자동 동기화와 `selfHeal: true`가 활성 상태이므로 Argo CD가 Deployment의 목표 복제본 수를 Git 선언(`replicas: 2`)으로 되돌립니다. ReplicaSet이 실제 Pod 수를 그 목표에 맞춥니다. 복구가 빠르면 Pod 네 개가 모두 준비되기 전에 다시 두 개로 줄어듭니다.
4. **Git의 목표를 새 값으로 배포**
   `lab/gitops/overlays/prod/patch-replicas.yaml`에서 `replicas`를 `4`로 바꾸고 이 파일만 커밋합니다. `origin`이 본인의 실습용 원격 저장소인지 확인한 다음 푸시합니다.

   ```bash
   git remote get-url origin
   git add lab/gitops/overlays/prod/patch-replicas.yaml
   git commit -m 'Scale demo-web to four replicas'
   git push origin HEAD:main
   ```

   다른 브랜치를 사용했다면 `main` 자리에 Application이 추적하는 브랜치 이름을 넣습니다.

   ```bash
   kubectl --context k3d-k8s-gitops-lab -n argocd get application demo-prod -w
   kubectl --context k3d-k8s-gitops-lab -n demo-prod get deployment demo-web -w
   ```

   두 명령은 각자 다른 터미널에서 실행합니다. 새 커밋이 감지되면 Argo CD가 설정을 반영하고 Deployment의 복제본 수가 `4/4`로 바뀝니다. Argo CD가 Git을 주기적으로 확인하므로 반영까지 시간이 걸릴 수 있습니다.

웹 시나리오의 **로컬 실습 가이드** 링크는 제공된 매니페스트로 재현하는 단계를 가리킵니다. **재생용 명령 예시** 중 HPA에는 Metrics Server와 HPA 설정이, Canary에는 Gateway API와 별도 오버레이가 필요합니다. Preview의 PR 기반 자동화 예시는 별도 ApplicationSet을 구성하는 상황을 보여줍니다.

---

## 5단계: 실제 클러스터 상태를 3D 웹앱으로 내보내기

스냅샷을 내보낼 때는 Node.js가 필요합니다. 로컬 클러스터가 실행 중일 때 아래 명령을 실행하면 웹의 **시나리오 → 스냅샷 JSON 불러오기**에서 열 수 있는 파일이 생성됩니다.

```bash
node lab/scripts/export-snapshot.mjs --context k3d-k8s-gitops-lab --namespace demo-prod --out lab/snapshots/live-prod.json
```

스냅샷은 캡처 시점의 네임스페이스 리소스를 보여줍니다. StatefulSet, ConfigMap, PVC와 조회 권한이 있는 경우 EndpointSlice 및 Secret 메타데이터도 포함됩니다. EndpointSlice는 Kubernetes가 관찰한 백엔드 주소와 준비 상태를 보여줍니다. Secret의 `data`와 `stringData`는 제외하지만, ConfigMap이나 매니페스트의 평문 환경 변수는 포함되므로 파일을 공유하기 전에 내용을 확인하세요. Argo CD의 동기화 상태는 4단계의 Application 조회 명령으로 확인합니다.

<a id="web-stack"></a>

### 웹 서비스 구축 예제를 실제 클러스터에 배포

웹의 **시나리오 → 웹 서비스 구축 → Nginx로 웹과 API 공개 → 시뮬레이션으로 복사**를 선택한 뒤 시뮬레이션에서 **YAML 파일 다운로드** 버튼으로 저장합니다. 2단계에서 만든 `demo-prod` 네임스페이스에 적용하세요. 아래의 `web-stack.yaml`은 다운로드한 파일의 경로로 바꿉니다.

```bash
kubectl --context k3d-k8s-gitops-lab apply -f web-stack.yaml
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status statefulset/db --timeout=180s
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/backend --timeout=120s
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/frontend --timeout=120s
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/nginx --timeout=120s
curl -fsS --resolve web.localhost:80:127.0.0.1 http://web.localhost/api/items
```

API에서 상품 목록을 확인하고 DB Pod를 교체해 보세요. DB가 내려간 시간이 짧으면 readiness 검사가 실패하기 전에 복구될 수 있습니다. 교체 후 같은 PVC가 붙고 API가 기존 상품을 반환하는지 확인합니다.

```bash
kubectl --context k3d-k8s-gitops-lab -n demo-prod delete pod db-0
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status statefulset/db --timeout=180s
kubectl --context k3d-k8s-gitops-lab -n demo-prod rollout status deployment/backend --timeout=120s
kubectl --context k3d-k8s-gitops-lab -n demo-prod get pvc/db-data
kubectl --context k3d-k8s-gitops-lab -n demo-prod get endpointslice -l kubernetes.io/service-name=backend
curl -fsS --retry 8 --retry-all-errors --retry-delay 1 --resolve web.localhost:80:127.0.0.1 http://web.localhost/api/items
```

실습이 끝나면 클러스터를 깔끔히 정리할 수 있습니다.

```bash
./lab/scripts/cluster-down.sh
```


## 공식 문서

- [Kubernetes Service](https://kubernetes.io/docs/concepts/services-networking/service/), [EndpointSlice](https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/), [NetworkPolicy](https://kubernetes.io/docs/concepts/services-networking/network-policies/)
- [K3s 네트워크 서비스](https://docs.k3s.io/networking/networking-services), [k3d에서 Service 노출](https://k3d.io/stable/usage/exposing_services/)
- [OpenGitOps 원칙](https://opengitops.dev/#principles), [Argo CD 설치](https://argo-cd.readthedocs.io/en/stable/getting_started/), [Argo CD 자동 동기화](https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/)
