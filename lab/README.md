# 로컬 Kubernetes · GitOps 실습 가이드 (터미널 전용)

웹 대시보드에 들어가지 않고 터미널(`kubectl`, `argocd`, `k9s`, `curl`)만으로 Kubernetes와 GitOps 핵심 원리를 실습하는 단계별 가이드입니다.

[브라우저 입문 과정](https://k8s-gitops-visualizer.vercel.app/#learn)에서 보낸 웹 요청, Pod 교체, 복제본 수 변경을 실제 클러스터에서 다시 관찰할 수 있습니다. 여기서는 `traefik/whoami` 공개 이미지를 사용합니다. 응답의 `Hostname`으로 어느 Pod가 응답했는지 확인합니다.

---

## 1단계: 도구 설치 및 클러스터 부트스트랩

macOS에 [Homebrew](https://brew.sh/), [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/), [kubectl](https://kubernetes.io/docs/tasks/tools/install-kubectl-macos/)을 준비합니다. Docker Desktop을 실행한 뒤 `docker info`에 서버 정보가 나오는지 확인합니다. k3d는 Docker 컨테이너 안에 실습용 Kubernetes 노드를 띄웁니다.

GitOps 단계에서는 내 원격 저장소에 배포 설정을 올립니다. 처음 시작한다면 [GitHub에서 이 저장소를 포크](https://github.com/pathas-dev/k8s-gitops-visualizer/fork)한 다음, 아래 URL의 `YOUR_USERNAME`을 내 계정 이름으로 바꿔 복제합니다.

```bash
git clone https://github.com/YOUR_USERNAME/k8s-gitops-visualizer.git
cd k8s-gitops-visualizer
```

터미널에서 저장소 루트에 있는지 `ls lab/scripts`로 확인한 뒤 아래 명령을 실행합니다.

```bash
# 1) Homebrew로 k3d, helm, argocd, k9s 설치
./lab/scripts/install-tools.sh

# 2) k3d 클러스터(server 1 + agent 2) 생성 및 Argo CD 설치
./lab/scripts/cluster-up.sh

# 실습 클러스터로 연결됐는지 확인
kubectl config current-context
kubectl get nodes
```

현재 컨텍스트는 `k3d-k8s-gitops-lab`이고 노드는 세 개입니다. 상태가 `Ready`가 되면 다음 단계로 넘어갑니다. `k3d version`은 기본 k3s 이미지를, `kubectl version`은 현재 서버와 클라이언트의 버전을 보여줍니다. `kubectl`과 API 서버를 한 마이너 버전 이내로 맞추세요.

---

<a id="kubernetes"></a>

## 2단계: Kubernetes 기본기 & 자가치유 실습 (Kustomize)

Argo CD를 연결하기 전에 먼저 Kustomize 오버레이로 `demo-prod` 네임스페이스에 앱을 띄워봅니다.

```bash
kubectl create namespace demo-prod --dry-run=client -o yaml | kubectl apply -f -
kubectl apply -k lab/gitops/overlays/prod
kubectl rollout status deployment/demo-web -n demo-prod
kubectl get all,ingress -n demo-prod
```

1. **트래픽 분산 확인 (웹 없이 `curl`로 확인)**
   ```bash
   for i in {1..6}; do curl -s http://prod.localhost | grep Hostname; done
   ```
2. **Pod 삭제 후 복제본 복구 관찰**
   ```bash
   # 한쪽 터미널에서 무중단 여부 모니터링
   while true; do curl -s -o /dev/null -w "%{http_code}\n" http://prod.localhost; sleep 0.3; done

   # 다른 터미널에서 Pod 1개 삭제
   kubectl delete pod -n demo-prod "$(kubectl get pod -n demo-prod -l app=demo-web -o jsonpath='{.items[0].metadata.name}')"
   ```
   -> ReplicaSet이 새 Pod를 생성하고 Deployment가 가용 복제본 `2/2`로 복구하는 과정을 `k9s`나 `kubectl get events -n demo-prod -w`로 확인하세요.
   모니터링 명령은 `Ctrl+C`로 종료합니다.
3. **YAML에서 원하는 복제본 수 변경**
   `lab/gitops/overlays/prod/patch-replicas.yaml`의 `replicas`를 `2`에서 `3`으로 바꾸고 적용합니다.

   ```bash
   kubectl apply -k lab/gitops/overlays/prod
   kubectl rollout status deployment/demo-web -n demo-prod
   kubectl get deployment demo-web -n demo-prod
   ```

   가용 복제본이 `3/3`이 되는 것을 확인합니다. 다음 실험에 앞서 파일의 값을 `2`로 돌리고 `kubectl apply -k lab/gitops/overlays/prod`를 한 번 더 실행합니다.

---

### 네트워크 흐름 비교

- **외부 → Pod**의 연결 순서는 호스트 80 → k3d 로드밸런서 → Traefik → `demo-web-svc:80` 백엔드 → Ready Pod입니다. 외부 DNS 없이도 Host 매칭을 확인할 수 있습니다.
  ```bash
  curl --resolve prod.localhost:80:127.0.0.1 http://prod.localhost/
  ```
- **Pod → 내부 Service**를 호출하면 클러스터 DNS가 `demo-web-svc`를 ClusterIP로 해석합니다. Service 데이터 플레인이 EndpointSlice의 백엔드를 선택하고, 이름이 `http`인 Pod 포트 80으로 연결합니다.
  ```bash
  kubectl run netcheck -n demo-prod --rm -i --restart=Never --image=busybox:1.37 -- wget -qO- http://demo-web-svc
  kubectl get endpointslice -n demo-prod -l kubernetes.io/service-name=demo-web-svc
  ```
- **Pod → 외부**로 연결할 때는 도메인의 DNS를 조회한 뒤 CNI와 노드 라우팅을 거칩니다. 출발지 IP와 NAT 적용 여부는 네트워크 구성에 따라 달라집니다.
  ```bash
  kubectl run netcheck -n demo-prod --rm -i --restart=Never --image=curlimages/curl:8.17.0 -- curl -fsS --max-time 15 https://example.com/
  ```

<a id="preview"></a>

## 3단계: Preview 환경(Kustomize 오버레이) 체험

```bash
kubectl create namespace demo-preview --dry-run=client -o yaml | kubectl apply -f -
kubectl apply -k lab/gitops/overlays/preview
kubectl rollout status deployment/demo-web -n demo-preview
curl -s http://preview.localhost | grep Hostname
```

같은 `base/`를 공유하면서 네임스페이스와 HTTP 호스트를 나눕니다. 네임스페이스 간 통신 제한이 필요하면 네트워크 플러그인이 지원하는 NetworkPolicy를 별도로 적용합니다.

---

<a id="gitops"></a>

## 4단계: Git으로 배포하고 Argo CD 자동 복구 확인

1. 본인의 Git 원격 저장소에 `lab/gitops/` 매니페스트를 푸시합니다. `lab/gitops/argocd/application-prod.yaml`의 `repoURL`에 그 저장소 주소를 입력합니다. `targetRevision: HEAD`는 원격 기본 브랜치를 가리킵니다. 다른 브랜치에 푸시할 경우 브랜치 이름을 `targetRevision`에 적습니다. 비공개 저장소라면 Argo CD에 자격 증명도 등록합니다.
2. Argo CD Application을 적용합니다.
   ```bash
   kubectl apply -f lab/gitops/argocd/application-prod.yaml
   kubectl get application demo-prod -n argocd -w
   ```
   `SYNC STATUS`가 `Synced`, `HEALTH STATUS`가 `Healthy`에 도달하면 `Ctrl+C`로 관찰을 마칩니다. `Synced`는 Git과 클러스터 설정이 일치한다는 뜻이고, `Healthy`는 앱 리소스가 정상 상태라는 뜻입니다. `curl -fsS http://prod.localhost/`로 요청이 Pod에 도착하는지 확인합니다.
3. **Drift 실험**: Application이 `Synced`와 `Healthy`가 되면 수동으로 레플리카를 4로 늘립니다.
   ```bash
   kubectl scale deployment/demo-web -n demo-prod --replicas=4
   kubectl get pods -n demo-prod -w
   ```
   -> 자동 동기화와 `selfHeal: true`가 활성 상태이므로 Argo CD가 관리 중인 Deployment를 Git 선언(`replicas: 2`)으로 되돌립니다. Argo CD가 Deployment의 목표 복제본 수를 수정하고, ReplicaSet이 실제 Pod 수를 그 목표에 맞춥니다.
4. **Git의 목표를 새 값으로 배포**
   `lab/gitops/overlays/prod/patch-replicas.yaml`에서 `replicas`를 `4`로 바꾸고 이 파일만 커밋합니다. 아래는 내 포크의 `main` 브랜치를 추적하는 일반 Git 작업 복사본의 예입니다. `origin`이 내 포크인지 확인한 다음 푸시합니다.

   ```bash
   git remote get-url origin
   git add lab/gitops/overlays/prod/patch-replicas.yaml
   git commit -m 'Scale demo-web to four replicas'
   git push origin HEAD:main
   ```

   다른 브랜치를 사용했다면 `main` 자리에 Application이 추적하는 브랜치 이름을 넣습니다.

   ```bash
   kubectl get application demo-prod -n argocd -w
   kubectl get deployment demo-web -n demo-prod -w
   ```

   두 명령은 각자 다른 터미널에서 실행합니다. 새 커밋이 감지되면 Argo CD가 설정을 반영하고 Deployment의 복제본 수가 `4/4`로 바뀝니다. Argo CD가 Git을 주기적으로 확인하므로 반영까지 시간이 걸릴 수 있습니다.

웹 시나리오의 **로컬 실습 가이드** 링크는 제공된 매니페스트로 재현하는 단계를 가리킵니다. **재생용 명령 예시** 중 HPA에는 Metrics Server와 HPA 설정이, Canary에는 Gateway API와 별도 오버레이가 필요합니다. Preview의 PR 기반 자동화 예시는 별도 ApplicationSet을 구성하는 상황을 보여줍니다.

---

## 5단계: 실제 클러스터 상태를 3D 웹앱으로 내보내기

Node.js와 pnpm은 스냅샷을 내보낼 때 필요합니다. 로컬 클러스터가 실행 중일 때 아래 명령을 실행하면 웹의 **시나리오 → 스냅샷 JSON 불러오기**에서 열 수 있는 파일이 생성됩니다.

```bash
pnpm lab:export -- --namespace demo-prod --out lab/snapshots/live-prod.json
```

스냅샷에는 StatefulSet, ConfigMap, PVC, EndpointSlice와 Secret 메타데이터도 포함됩니다. EndpointSlice는 Kubernetes가 관찰한 백엔드 주소와 준비 상태를 보여줍니다. Secret의 `data`와 `stringData` 값은 저장하지 않습니다.

**웹 서비스 구축** 예제를 배포했다면 DB가 복구된 뒤 API의 readiness와 EndpointSlice 갱신을 확인할 수 있습니다.

```bash
kubectl -n demo-prod wait --for=condition=Ready pod -l app=backend --timeout=120s
kubectl -n demo-prod get endpointslice -l kubernetes.io/service-name=backend -o yaml
```

실습이 끝나면 클러스터를 깔끔히 정리할 수 있습니다.

```bash
./lab/scripts/cluster-down.sh
```


## 공식 문서

- [Kubernetes Service](https://kubernetes.io/docs/concepts/services-networking/service/), [EndpointSlice](https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/), [NetworkPolicy](https://kubernetes.io/docs/concepts/services-networking/network-policies/)
- [K3s 네트워크 서비스](https://docs.k3s.io/networking/networking-services), [k3d에서 Service 노출](https://k3d.io/stable/usage/exposing_services/)
- [OpenGitOps 원칙](https://opengitops.dev/#principles), [Argo CD 설치](https://argo-cd.readthedocs.io/en/stable/getting_started/), [Argo CD 자동 동기화](https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/)
