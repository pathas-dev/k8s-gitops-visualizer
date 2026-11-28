# 로컬 Kubernetes · GitOps 실습 가이드 (터미널 전용)

웹 대시보드에 들어가지 않고 터미널(`kubectl`, `argocd`, `k9s`, `curl`)만으로 Kubernetes와 GitOps 핵심 원리를 실습하는 단계별 가이드입니다.

---

## 1단계: 도구 설치 및 클러스터 부트스트랩

```bash
# 1) Homebrew로 k3d, helm, argocd, k9s 설치
./lab/scripts/install-tools.sh

# 2) k3d 클러스터(server 1 + agent 2) 생성 및 Argo CD 설치
./lab/scripts/cluster-up.sh
```

설치가 끝나면 `k9s`에서 리소스 변화를 관찰할 수 있습니다. `k3d version`은 기본 k3s 이미지를, `kubectl version`은 현재 클러스터의 서버 버전을 보여줍니다. `kubectl`과 API 서버는 한 마이너 버전 이내로 맞추세요. 이 실습은 Metrics Server를 끄므로 CPU 기반 HPA를 실제로 동작시키려면 먼저 이를 활성화해야 합니다.

---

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

## 3단계: Preview 환경(Kustomize 오버레이) 체험

```bash
kubectl create namespace demo-preview --dry-run=client -o yaml | kubectl apply -f -
kubectl apply -k lab/gitops/overlays/preview
kubectl rollout status deployment/demo-web -n demo-preview
curl -s http://preview.localhost | grep Hostname
```

같은 `base/`를 공유하면서 네임스페이스와 HTTP 호스트를 나눕니다. 네임스페이스 간 통신 제한이 필요하면 네트워크 플러그인이 지원하는 NetworkPolicy를 별도로 적용합니다.

---

## 4단계: Argo CD 연결 & Drift 자동 원복 실험

1. 본인의 Git 저장소에 `lab/gitops/` 매니페스트를 푸시하고, `lab/gitops/argocd/application-prod.yaml`의 `repoURL`을 Argo CD에서 접근할 수 있는 URL로 바꿉니다. 비공개 저장소라면 Argo CD에 자격 증명도 등록합니다.
2. Argo CD Application을 적용합니다.
   ```bash
   kubectl apply -f lab/gitops/argocd/application-prod.yaml
   kubectl get application demo-prod -n argocd -w
   ```
3. **Drift 실험**: Application이 `Synced`와 `Healthy`가 되면 수동으로 레플리카를 4로 늘립니다.
   ```bash
   kubectl scale deployment/demo-web -n demo-prod --replicas=4
   kubectl get pods -n demo-prod -w
   ```
   -> 자동 동기화와 `selfHeal: true`가 활성 상태이므로 Argo CD가 관리 중인 Deployment를 Git 선언(`replicas: 2`)으로 되돌립니다. Argo CD가 Deployment의 목표 복제본 수를 수정하고, ReplicaSet이 실제 Pod 수를 그 목표에 맞춥니다.

---

## 5단계: 실제 클러스터 상태를 3D 웹앱으로 내보내기

로컬 클러스터가 띄워진 상태에서 아래 명령을 실행하면 `web/`의 **스냅샷 JSON 불러오기** 버튼으로 3D 공간에 띄울 수 있는 파일이 생성됩니다.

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
