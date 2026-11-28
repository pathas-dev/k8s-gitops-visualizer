import type { ClusterEdge, ClusterNode, Scenario } from '../types/topology'

const YAML_GIT_COMMIT = `# gitops/overlays/prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: demo-prod
resources:
  - ../../base
patches:
  - path: patch-replicas.yaml
images:
  - name: ghcr.io/demo/web-echo
    newTag: v1.4.2`

const YAML_ARGOCD_APP = `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: demo-prod
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/pathas/k8s-gitops-lab.git
    targetRevision: HEAD
    path: lab/gitops/overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: demo-prod
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true`

const YAML_INGRESS = `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: demo-web-ingress
  namespace: demo-prod
spec:
  rules:
    - host: prod.localhost
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: demo-web-svc
                port:
                  number: 80`

const YAML_SERVICE = `apiVersion: v1
kind: Service
metadata:
  name: demo-web-svc
  namespace: demo-prod
spec:
  type: ClusterIP
  selector:
    app: demo-web
  ports:
    - port: 80
      targetPort: 8080`

const makeDeploymentYaml = (replicas: number, tag = 'v1.4.2') => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: demo-web
  namespace: demo-prod
spec:
  replicas: ${replicas}
  selector:
    matchLabels:
      app: demo-web
  template:
    metadata:
      labels:
        app: demo-web
    spec:
      containers:
        - name: web
          image: ghcr.io/demo/web-echo:${tag}
          ports:
            - containerPort: 8080
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080
            initialDelaySeconds: 2
            periodSeconds: 3`

const makeReplicaSetYaml = (desired: number, ready: number, hash = '7f9c8b4d') => `apiVersion: apps/v1
kind: ReplicaSet
metadata:
  name: demo-web-${hash}
  namespace: demo-prod
  ownerReferences:
    - kind: Deployment
      name: demo-web
status:
  replicas: ${desired}
  readyReplicas: ${ready}
  availableReplicas: ${ready}`

const makePodYaml = (
  name: string,
  phase: 'Running' | 'Pending' | 'Terminating',
  ready: boolean,
  nodeName: string,
  tag = 'v1.4.2',
) => `apiVersion: v1
kind: Pod
metadata:
  name: ${name}
  namespace: demo-prod
  labels:
    app: demo-web
spec:
  nodeName: ${nodeName}
  containers:
    - name: web
      image: ghcr.io/demo/web-echo:${tag}
status:
  phase: ${phase}
  conditions:
    - type: Ready
      status: "${ready ? 'True' : 'False'}"`

// Shared spatial coordinates keep the 3D scene grounded and legible across steps.
const POS = {
  git: [-6.0, 0.8, -3.2] as [number, number, number],
  argocd: [-2.2, 0.8, -3.2] as [number, number, number],
  ingress: [-4.6, 0.7, 2.2] as [number, number, number],
  service: [-1.4, 0.6, 2.2] as [number, number, number],
  deployment: [1.8, 0.9, -0.4] as [number, number, number],
  replicaset: [4.2, 0.7, -0.4] as [number, number, number],
  pod1: [6.4, 0.5, -2.0] as [number, number, number],
  pod2: [6.4, 0.5, 1.4] as [number, number, number],
  pod3: [6.4, 0.5, -3.9] as [number, number, number],
  pod4: [6.4, 0.5, 3.3] as [number, number, number],
}

function baseControlNodes(
  gitHealth: ClusterNode['health'],
  argoHealth: ClusterNode['health'],
): ClusterNode[] {
  return [
    {
      id: 'git-repo',
      name: 'gitops/prod',
      kind: 'git',
      namespace: 'github/main',
      position: POS.git,
      health: gitHealth,
      summary:
        '클러스터의 목표 상태(Desired State)를 선언한 Git 저장소입니다. 모든 변경은 이 커밋에서 출발합니다.',
      imageTag: 'v1.4.2',
      yaml: YAML_GIT_COMMIT,
    },
    {
      id: 'argocd-ctrl',
      name: 'argocd-controller',
      kind: 'argocd',
      namespace: 'argocd',
      position: POS.argocd,
      health: argoHealth,
      summary:
        'Git 저장소와 실제 클러스터 상태를 주기적으로 비교해 차이가 발생하면 자동으로 동기화(Sync)합니다.',
      yaml: YAML_ARGOCD_APP,
    },
  ]
}

function steadyDataPlaneNodes(replicas = 2): ClusterNode[] {
  return [
    {
      id: 'ing-web',
      name: 'demo-web-ingress',
      kind: 'ingress',
      namespace: 'demo-prod',
      position: POS.ingress,
      health: 'synced',
      summary: '외부 HTTP 요청(prod.localhost)을 받아 내부 Service로 라우팅하는 진입점입니다.',
      yaml: YAML_INGRESS,
    },
    {
      id: 'svc-web',
      name: 'demo-web-svc',
      kind: 'service',
      namespace: 'demo-prod',
      position: POS.service,
      health: 'synced',
      summary: 'label selector(app=demo-web)와 ReadinessProbe를 통과한 Pod들로만 트래픽을 분산합니다.',
      yaml: YAML_SERVICE,
    },
    {
      id: 'dep-web',
      name: 'demo-web',
      kind: 'deployment',
      namespace: 'demo-prod',
      position: POS.deployment,
      health: 'synced',
      replicas: `${replicas}/${replicas}`,
      imageTag: 'v1.4.2',
      summary: '선언된 레플리카 수와 롤링 업데이트 전략을 관리하는 상위 워크로드 컨트롤러입니다.',
      yaml: makeDeploymentYaml(replicas),
    },
    {
      id: 'rs-web',
      name: 'demo-web-7f9c8b4d',
      kind: 'replicaset',
      namespace: 'demo-prod',
      position: POS.replicaset,
      health: 'synced',
      replicas: `${replicas}/${replicas}`,
      summary: 'Deployment가 생성한 하위 컨트롤러로, 실제 Pod 개수 유지를 직접 책임집니다.',
      yaml: makeReplicaSetYaml(replicas, replicas),
    },
  ]
}

const STEADY_EDGES: ClusterEdge[] = [
  { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true, label: 'Watch HEAD' },
  { id: 'e-argo-dep', from: 'argocd-ctrl', to: 'dep-web', kind: 'gitops', active: false, label: 'Synced' },
  { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true, label: 'HTTP :80' },
  { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true },
  { id: 'e-svc-pod2', from: 'svc-web', to: 'pod-2', kind: 'traffic', active: true },
  { id: 'e-dep-rs', from: 'dep-web', to: 'rs-web', kind: 'owns', active: true },
  { id: 'e-rs-pod1', from: 'rs-web', to: 'pod-1', kind: 'owns', active: true },
  { id: 'e-rs-pod2', from: 'rs-web', to: 'pod-2', kind: 'owns', active: true },
]

export const SCENARIOS: Scenario[] = [
  {
    id: 'gitops-bootstrap',
    title: '1. GitOps 초기 세팅 & 자동 Sync',
    subtitle: 'Git 커밋이 Argo CD를 통해 클러스터 리소스로 실현되는 과정',
    badge: 'Bootstrap',
    steps: [
      {
        id: 'boot-1',
        title: 'Git 저장소에 매니페스트 커밋 & Argo CD 등록',
        command: 'kubectl apply -f lab/gitops/argocd/application-prod.yaml',
        description:
          '아직 demo-prod 네임스페이스에는 아무 리소스도 없습니다. Argo CD가 Git의 overlay 설정을 읽고 클러스터와의 차이(OutOfSync)를 감지합니다.',
        gitOpsStatus: 'OutOfSync',
        nodes: baseControlNodes('synced', 'out-of-sync'),
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true, label: 'Fetch Manifests' },
        ],
        eventLog: [
          '16:00:01 gitops/prod: commit 94f2a1d (replicas=2, tag=v1.4.2)',
          '16:00:03 argocd-controller: Application demo-prod status -> OutOfSync',
          '16:00:03 argocd-controller: automated sync policy triggered',
        ],
      },
      {
        id: 'boot-2',
        title: 'Argo CD가 Ingress · Service · Deployment 적용',
        command: 'argocd app sync demo-prod && argocd app get demo-prod',
        description:
          'Argo CD가 Kubernetes API 서버에 선언형 YAML을 적용합니다. Ingress, Service, Deployment가 먼저 생성되며 Deployment는 ReplicaSet을 만듭니다.',
        gitOpsStatus: 'Progressing',
        nodes: [
          ...baseControlNodes('synced', 'syncing'),
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'syncing',
            summary: 'prod.localhost 도메인 규칙을 Traefik 인그레스 컨트롤러에 등록 중입니다.',
            yaml: YAML_INGRESS,
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'syncing',
            summary: 'ClusterIP를 할당받았으나 아직 Ready 상태의 Endpoint Pod를 기다리는 중입니다.',
            yaml: YAML_SERVICE,
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'syncing',
            replicas: '0/2',
            imageTag: 'v1.4.2',
            summary: 'Deployment가 목표 레플리카 2개를 맞추기 위해 ReplicaSet을 스케일업합니다.',
            yaml: makeDeploymentYaml(2),
          },
          {
            id: 'rs-web',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: POS.replicaset,
            health: 'syncing',
            replicas: '0/2',
            summary: '새 Pod 2개를 스케줄링 큐에 등록하는 중입니다.',
            yaml: makeReplicaSetYaml(2, 0),
          },
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-argo-dep', from: 'argocd-ctrl', to: 'dep-web', kind: 'gitops', active: true, label: 'Apply YAML' },
          { id: 'e-argo-ing', from: 'argocd-ctrl', to: 'ing-web', kind: 'gitops', active: true },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: false },
          { id: 'e-dep-rs', from: 'dep-web', to: 'rs-web', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:00:04 argocd-controller: syncing 4 resources to namespace demo-prod',
          '16:00:05 deployment/demo-web: Scaled up replica set demo-web-7f9c8b4d to 2',
          '16:00:06 service/demo-web-svc: Waiting for ready endpoints',
        ],
      },
      {
        id: 'boot-3',
        title: 'Pod 2개 ReadinessProbe 통과 & Synced 완료',
        command: 'curl -sI http://prod.localhost/healthz',
        description:
          '2개의 Pod가 k3d 워커 노드에 스케줄링되어 /healthz 프로브를 통과했습니다. 이제 Service가 트래픽을 분산하고 GitOps 상태가 Synced로 수렴합니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          ...steadyDataPlaneNodes(2),
          {
            id: 'pod-1',
            name: 'demo-web-7f9c8b4d-ax92k',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod1,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: 'k3d-agent-0 노드에 배치되어 ReadinessProbe(200 OK)를 통과한 실행 중 Pod입니다.',
            yaml: makePodYaml('demo-web-7f9c8b4d-ax92k', 'Running', true, 'k3d-agent-0'),
          },
          {
            id: 'pod-2',
            name: 'demo-web-7f9c8b4d-m4p1z',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod2,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: 'k3d-agent-1 노드에 배치되어 트래픽을 정상 처리 중인 두 번째 Pod입니다.',
            yaml: makePodYaml('demo-web-7f9c8b4d-m4p1z', 'Running', true, 'k3d-agent-1'),
          },
        ],
        edges: STEADY_EDGES,
        eventLog: [
          '16:00:09 kubelet: Pod demo-web-7f9c8b4d-ax92k ReadinessProbe succeeded',
          '16:00:10 kubelet: Pod demo-web-7f9c8b4d-m4p1z ReadinessProbe succeeded',
          '16:00:11 argocd-controller: Synced & Healthy (revision 94f2a1d)',
        ],
      },
    ],
  },
  {
    id: 'pod-self-heal',
    title: '2. Pod 장애 주입 & Kubernetes 자가치유',
    subtitle: 'Pod 강제 종료 시 트래픽 차단과 ReplicaSet 자동 복구 흐름',
    badge: 'Self-Heal',
    steps: [
      {
        id: 'heal-1',
        title: '정상 운영 상태 (2/2 Ready)',
        command: 'kubectl get pods -n demo-prod -o wide',
        description:
          '2개의 Pod가 모두 정상 응답하며 Ingress와 Service가 양쪽 Pod로 균등하게 HTTP 트래픽을 전달하는 상태입니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          ...steadyDataPlaneNodes(2),
          {
            id: 'pod-1',
            name: 'demo-web-7f9c8b4d-ax92k',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod1,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: 'k3d-agent-0에서 정상 서빙 중인 Pod입니다.',
            yaml: makePodYaml('demo-web-7f9c8b4d-ax92k', 'Running', true, 'k3d-agent-0'),
          },
          {
            id: 'pod-2',
            name: 'demo-web-7f9c8b4d-m4p1z',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod2,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: 'k3d-agent-1에서 정상 서빙 중인 Pod입니다.',
            yaml: makePodYaml('demo-web-7f9c8b4d-m4p1z', 'Running', true, 'k3d-agent-1'),
          },
        ],
        edges: STEADY_EDGES,
        eventLog: [
          '16:05:00 endpoints/demo-web-svc: 2 ready addresses (10.42.1.8, 10.42.2.5)',
          '16:05:02 curl http://prod.localhost -> 200 OK',
        ],
      },
      {
        id: 'heal-2',
        title: 'Pod 1개 강제 삭제 (장애 발생 및 트래픽 우회)',
        command: 'kubectl delete pod demo-web-7f9c8b4d-m4p1z -n demo-prod',
        description:
          'm4p1z Pod가 Terminating 상태가 되자 Service는 즉시 해당 Pod로의 트래픽 전달을 끊고, 살아있는 ax92k Pod로만 라우팅해 무중단을 유지합니다.',
        gitOpsStatus: 'Degraded',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'synced',
            summary: '외부 요청은 중단 없이 Service로 전달됩니다.',
            yaml: YAML_INGRESS,
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: 'Terminating Pod를 Endpoint에서 즉시 제외하고 pod-1로만 트래픽을 보냅니다.',
            yaml: YAML_SERVICE,
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'degraded',
            replicas: '1/2',
            imageTag: 'v1.4.2',
            summary: '가용 Pod가 목표(2)보다 적어 Degraded 상태가 되었습니다.',
            yaml: makeDeploymentYaml(2),
          },
          {
            id: 'rs-web',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: POS.replicaset,
            health: 'syncing',
            replicas: '1/2',
            summary: '현재 1개 != 목표 2개 차이를 감지하고 즉시 새 Pod 생성을 시작했습니다.',
            yaml: makeReplicaSetYaml(2, 1),
          },
          {
            id: 'pod-1',
            name: 'demo-web-7f9c8b4d-ax92k',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod1,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: '유일하게 남은 정상 Pod로 전체 트래픽을 받아 처리 중입니다.',
            yaml: makePodYaml('demo-web-7f9c8b4d-ax92k', 'Running', true, 'k3d-agent-0'),
          },
          {
            id: 'pod-2',
            name: 'demo-web-7f9c8b4d-m4p1z',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod2,
            health: 'terminating',
            imageTag: 'v1.4.2',
            summary: 'SIGTERM을 받고 종료 중인 Pod입니다. Service 엔드포인트에서 제거되었습니다.',
            yaml: makePodYaml('demo-web-7f9c8b4d-m4p1z', 'Terminating', false, 'k3d-agent-1'),
          },
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true },
          { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true, label: '100% Fallback' },
          { id: 'e-dep-rs', from: 'dep-web', to: 'rs-web', kind: 'owns', active: true },
          { id: 'e-rs-pod1', from: 'rs-web', to: 'pod-1', kind: 'owns', active: true },
          { id: 'e-rs-pod2', from: 'rs-web', to: 'pod-2', kind: 'owns', active: false },
        ],
        eventLog: [
          '16:05:14 kubelet: Killing container web in demo-web-7f9c8b4d-m4p1z',
          '16:05:14 endpoints/demo-web-svc: removed 10.42.2.5 (Graceful Shutdown)',
          '16:05:15 replicaset-controller: Created pod demo-web-7f9c8b4d-q8v7n',
        ],
      },
      {
        id: 'heal-3',
        title: '신규 Pod 스케줄링 & 자가치유 완료',
        command: 'kubectl get events -n demo-prod --sort-by=.lastTimestamp',
        description:
          'ReplicaSet이 새로 만든 q8v7n Pod가 ReadinessProbe를 통과해 Service에 편입되었습니다. 별도 개입 없이 2/2 정상 상태로 자가치유되었습니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          ...steadyDataPlaneNodes(2),
          {
            id: 'pod-1',
            name: 'demo-web-7f9c8b4d-ax92k',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod1,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: 'k3d-agent-0에서 계속 무중단 서빙 중인 Pod입니다.',
            yaml: makePodYaml('demo-web-7f9c8b4d-ax92k', 'Running', true, 'k3d-agent-0'),
          },
          {
            id: 'pod-2',
            name: 'demo-web-7f9c8b4d-q8v7n',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod2,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: 'ReplicaSet 자가치유로 새로 기동되어 Ready 상태가 된 교체 Pod입니다.',
            yaml: makePodYaml('demo-web-7f9c8b4d-q8v7n', 'Running', true, 'k3d-agent-1'),
          },
        ],
        edges: STEADY_EDGES,
        eventLog: [
          '16:05:19 kubelet: Started container web in demo-web-7f9c8b4d-q8v7n',
          '16:05:21 endpoints/demo-web-svc: added 10.42.2.12 (2/2 Ready)',
          '16:05:21 status: Cluster self-healed with zero dropped requests',
        ],
      },
    ],
  },
  {
    id: 'drift-recovery',
    title: '3. 수동 변경 Drift 감지 & Argo CD 자동 원복',
    subtitle: 'kubectl 수동 조작 시 GitOps가 선언 상태로 강제 회귀(selfHeal)하는 원리',
    badge: 'GitOps Drift',
    steps: [
      {
        id: 'drift-1',
        title: '터미널에서 수동으로 replicas=4 스케일 변경 (Drift 발생)',
        command: 'kubectl scale deployment/demo-web -n demo-prod --replicas=4',
        description:
          '누군가 Git 커밋 없이 kubectl로 직접 replicas를 4로 올렸습니다. Pod 4개가 뜨지만 Git(replicas=2)과 불일치하므로 Argo CD는 즉시 OutOfSync를 표시합니다.',
        gitOpsStatus: 'OutOfSync',
        nodes: [
          ...baseControlNodes('synced', 'out-of-sync'),
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'synced',
            summary: '트래픽 유입은 정상 유지됩니다.',
            yaml: YAML_INGRESS,
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: '임시로 4개 Pod 모두로 트래픽을 분산하고 있습니다.',
            yaml: YAML_SERVICE,
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'out-of-sync',
            replicas: '4/2 (Drift)',
            imageTag: 'v1.4.2',
            summary: 'Git 선언(2)과 Live 상태(4)가 충돌해 Argo CD가 Drift로 감지한 리소스입니다.',
            yaml: makeDeploymentYaml(4),
          },
          {
            id: 'rs-web',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: POS.replicaset,
            health: 'out-of-sync',
            replicas: '4/4',
            summary: '수동 명령에 의해 임시로 Pod 4개를 유지 중입니다.',
            yaml: makeReplicaSetYaml(4, 4),
          },
          {
            id: 'pod-1',
            name: 'demo-web-7f9c8b4d-ax92k',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod1,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: '기존 정상 Pod #1',
            yaml: makePodYaml('demo-web-7f9c8b4d-ax92k', 'Running', true, 'k3d-agent-0'),
          },
          {
            id: 'pod-2',
            name: 'demo-web-7f9c8b4d-q8v7n',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod2,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: '기존 정상 Pod #2',
            yaml: makePodYaml('demo-web-7f9c8b4d-q8v7n', 'Running', true, 'k3d-agent-1'),
          },
          {
            id: 'pod-3',
            name: 'demo-web-7f9c8b4d-t2k9w',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod3,
            health: 'out-of-sync',
            imageTag: 'v1.4.2',
            summary: 'Git에 정의되지 않은 수동 스케일아웃 Pod #3 (정리 대상)',
            yaml: makePodYaml('demo-web-7f9c8b4d-t2k9w', 'Running', true, 'k3d-agent-0'),
          },
          {
            id: 'pod-4',
            name: 'demo-web-7f9c8b4d-z7x3m',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod4,
            health: 'out-of-sync',
            imageTag: 'v1.4.2',
            summary: 'Git에 정의되지 않은 수동 스케일아웃 Pod #4 (정리 대상)',
            yaml: makePodYaml('demo-web-7f9c8b4d-z7x3m', 'Running', true, 'k3d-agent-1'),
          },
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true, label: 'Desired: 2' },
          { id: 'e-argo-dep', from: 'argocd-ctrl', to: 'dep-web', kind: 'gitops', active: true, label: 'Diff: 2 != 4' },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true },
          { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true },
          { id: 'e-svc-pod2', from: 'svc-web', to: 'pod-2', kind: 'traffic', active: true },
          { id: 'e-svc-pod3', from: 'svc-web', to: 'pod-3', kind: 'traffic', active: true },
          { id: 'e-svc-pod4', from: 'svc-web', to: 'pod-4', kind: 'traffic', active: true },
          { id: 'e-dep-rs', from: 'dep-web', to: 'rs-web', kind: 'owns', active: true },
          { id: 'e-rs-pod1', from: 'rs-web', to: 'pod-1', kind: 'owns', active: true },
          { id: 'e-rs-pod2', from: 'rs-web', to: 'pod-2', kind: 'owns', active: true },
          { id: 'e-rs-pod3', from: 'rs-web', to: 'pod-3', kind: 'owns', active: true },
          { id: 'e-rs-pod4', from: 'rs-web', to: 'pod-4', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:10:02 kubectl: deployment.apps/demo-web scaled to 4',
          '16:10:04 argocd-controller: Diff detected on spec.replicas (Git=2, Live=4)',
          '16:10:04 argocd-controller: selfHeal=true -> initiating reconciliation',
        ],
      },
      {
        id: 'drift-2',
        title: 'Argo CD selfHeal 개입 & 초과 Pod 정리',
        command: 'argocd app diff demo-prod',
        description:
          'Argo CD가 Git 매니페스트(replicas=2)를 다시 적용해 Drift를 덮어씁니다. 초과 생성된 2개의 Pod가 안전하게 Terminating 됩니다.',
        gitOpsStatus: 'Progressing',
        nodes: [
          ...baseControlNodes('synced', 'syncing'),
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'synced',
            summary: 'Ingress 설정은 동일하므로 변경 없이 유지됩니다.',
            yaml: YAML_INGRESS,
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: '종료 중인 Pod 2개를 Endpoint에서 제외합니다.',
            yaml: YAML_SERVICE,
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'syncing',
            replicas: '2/2',
            imageTag: 'v1.4.2',
            summary: 'Argo CD에 의해 spec.replicas가 다시 2로 복원되었습니다.',
            yaml: makeDeploymentYaml(2),
          },
          {
            id: 'rs-web',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: POS.replicaset,
            health: 'syncing',
            replicas: '2/2',
            summary: '초과 Pod 2개에 종료 신호를 보냅니다.',
            yaml: makeReplicaSetYaml(2, 2),
          },
          {
            id: 'pod-1',
            name: 'demo-web-7f9c8b4d-ax92k',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod1,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: '유지되는 정상 Pod #1',
            yaml: makePodYaml('demo-web-7f9c8b4d-ax92k', 'Running', true, 'k3d-agent-0'),
          },
          {
            id: 'pod-2',
            name: 'demo-web-7f9c8b4d-q8v7n',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod2,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: '유지되는 정상 Pod #2',
            yaml: makePodYaml('demo-web-7f9c8b4d-q8v7n', 'Running', true, 'k3d-agent-1'),
          },
          {
            id: 'pod-3',
            name: 'demo-web-7f9c8b4d-t2k9w',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod3,
            health: 'terminating',
            imageTag: 'v1.4.2',
            summary: 'selfHeal 스케일다운으로 종료 중인 Pod #3',
            yaml: makePodYaml('demo-web-7f9c8b4d-t2k9w', 'Terminating', false, 'k3d-agent-0'),
          },
          {
            id: 'pod-4',
            name: 'demo-web-7f9c8b4d-z7x3m',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod4,
            health: 'terminating',
            imageTag: 'v1.4.2',
            summary: 'selfHeal 스케일다운으로 종료 중인 Pod #4',
            yaml: makePodYaml('demo-web-7f9c8b4d-z7x3m', 'Terminating', false, 'k3d-agent-1'),
          },
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-argo-dep', from: 'argocd-ctrl', to: 'dep-web', kind: 'gitops', active: true, label: 'Enforce Git=2' },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true },
          { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true },
          { id: 'e-svc-pod2', from: 'svc-web', to: 'pod-2', kind: 'traffic', active: true },
          { id: 'e-dep-rs', from: 'dep-web', to: 'rs-web', kind: 'owns', active: true },
          { id: 'e-rs-pod1', from: 'rs-web', to: 'pod-1', kind: 'owns', active: true },
          { id: 'e-rs-pod2', from: 'rs-web', to: 'pod-2', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:10:06 argocd-controller: Applied deployment/demo-web (replicas=2)',
          '16:10:07 replicaset-controller: Deleted pod demo-web-7f9c8b4d-t2k9w',
          '16:10:07 replicaset-controller: Deleted pod demo-web-7f9c8b4d-z7x3m',
        ],
      },
      {
        id: 'drift-3',
        title: 'Git 단일 진실 원천(Single Source of Truth) 복원 완료',
        command: 'kubectl get deploy -n demo-prod && argocd app get demo-prod',
        description:
          '클러스터가 Git 저장소의 선언(replicas=2)과 100% 일치하는 Synced 상태로 복구되었습니다. 진정한 변경은 반드시 Git 커밋으로만 반영됩니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          ...steadyDataPlaneNodes(2),
          {
            id: 'pod-1',
            name: 'demo-web-7f9c8b4d-ax92k',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod1,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: 'Git 선언과 일치하는 정상 Pod #1',
            yaml: makePodYaml('demo-web-7f9c8b4d-ax92k', 'Running', true, 'k3d-agent-0'),
          },
          {
            id: 'pod-2',
            name: 'demo-web-7f9c8b4d-q8v7n',
            kind: 'pod',
            namespace: 'demo-prod',
            position: POS.pod2,
            health: 'synced',
            imageTag: 'v1.4.2',
            summary: 'Git 선언과 일치하는 정상 Pod #2',
            yaml: makePodYaml('demo-web-7f9c8b4d-q8v7n', 'Running', true, 'k3d-agent-1'),
          },
        ],
        edges: STEADY_EDGES,
        eventLog: [
          '16:10:11 argocd-controller: Sync succeeded, status -> Synced & Healthy',
          '16:10:12 audit: Manual drift reverted automatically without downtime',
        ],
      },
    ],
  },
]
