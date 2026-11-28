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

설치가 끝나면 터미널 모니터링 도구 `k9s`를 켜 두고 리소스 변화를 실시간으로 관찰할 수 있습니다.

---

## 2단계: Kubernetes 기본기 & 자가치유 실습 (Kustomize)

Argo CD를 연결하기 전에 먼저 Kustomize 오버레이로 `demo-prod` 네임스페이스에 앱을 띄워봅니다.

```bash
kubectl create namespace demo-prod --dry-run=client -o yaml | kubectl apply -f -
kubectl apply -k lab/gitops/overlays/prod
kubectl get all,ingress -n demo-prod
```

1. **트래픽 분산 확인 (웹 없이 `curl`로 확인)**
   ```bash
   for i in {1..6}; do curl -s http://prod.localhost | grep Hostname; done
   ```
2. **Pod 강제 삭제 후 자가치유(Self-Heal) 관찰**
   ```bash
   # 한쪽 터미널에서 무중단 여부 모니터링
   while true; do curl -s -o /dev/null -w "%{http_code}\n" http://prod.localhost; sleep 0.3; done

   # 다른 터미널에서 Pod 1개 강제 삭제
   kubectl delete pod -n demo-prod "$(kubectl get pod -n demo-prod -l app=demo-web -o jsonpath='{.items[0].metadata.name}')"
   ```
   -> ReplicaSet이 즉시 새 Pod를 생성해 `2/2`로 복구하는 과정을 `k9s`나 `kubectl get events -n demo-prod -w`로 확인하세요.

---

## 3단계: Preview 환경(브랜치별 오버레이) 체험

```bash
kubectl create namespace demo-preview --dry-run=client -o yaml | kubectl apply -f -
kubectl apply -k lab/gitops/overlays/preview
curl -s http://preview.localhost | grep Hostname
```

같은 `base/` 매니페스트를 공유하면서 오버레이만으로 `prod.localhost`와 `preview.localhost`가 완전히 격리되는 구조를 확인할 수 있습니다.

---

## 4단계: Argo CD 연결 & Drift 자동 원복 실험

1. `lab/gitops/argocd/application-prod.yaml`의 `repoURL`을 본인의 GitHub(또는 로컬 Gitea) 저장소 URL로 수정하고 푸시합니다.
2. Argo CD Application을 적용합니다.
   ```bash
   kubectl apply -f lab/gitops/argocd/application-prod.yaml
   ```
3. **Drift 실험**: 터미널에서 수동으로 레플리카를 4로 늘려 봅니다.
   ```bash
   kubectl scale deployment/demo-web -n demo-prod --replicas=4
   kubectl get pods -n demo-prod -w
   ```
   -> `selfHeal: true` 덕분에 Argo CD가 Git 선언(`replicas: 2`)과의 차이를 감지하고 자동으로 `2`로 되돌립니다.

---

## 5단계: 실제 클러스터 상태를 3D 웹앱으로 내보내기

로컬 클러스터가 띄워진 상태에서 아래 명령을 실행하면 `web/`의 **스냅샷 JSON 불러오기** 버튼으로 3D 공간에 띄울 수 있는 파일이 생성됩니다.

```bash
pnpm lab:export -- --namespace demo-prod --out lab/snapshots/live-prod.json
```

실습이 끝나면 클러스터를 깔끔히 정리할 수 있습니다.

```bash
./lab/scripts/cluster-down.sh
```
