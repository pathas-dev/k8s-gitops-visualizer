import { WEB_SERVICE_SCENARIO } from './webServiceScenario.ts'
import type { ClusterEdge, ClusterNode, ResourceHealth, Scenario } from '../types/topology'
import {
  LAB_BROKEN_IMAGE,
  LAB_CANARY_REQUEST,
  LAB_DELETE_ARGO_APP,
  LAB_DELETE_POD,
  LAB_DEPLOY,
  LAB_GITOPS_UP,
  LAB_GIT_CLONE_AND_PUSH_3,
  LAB_GIT_REVERT_SCALE,
  LAB_IMAGE,
  LAB_KUBECTL,
  LAB_LOCAL_GIT_IN_CLUSTER,
  LAB_NEXT_IMAGE,
  LAB_PREVIEW_REQUEST,
  LAB_PROD,
  LAB_REQUEST,
  LAB_ROLLOUT,
  LAB_SCALE_DRIFT,
  LAB_SYNC_REFRESH,
  LAB_SYNC_STATUS,
  labImageRollout,
} from './localLab.ts'

const YAML_GIT_COMMIT = `# gitops/overlays/prod/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: demo-prod
resources:
  - ../../base
patches:
  - path: patch-replicas.yaml
images:
  - name: traefik/whoami
    newTag: v1.10`

const makeGitManifest = (path: string, tag: string, note: string) => `# ${note}
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: ${path.includes('preview') ? 'demo-preview' : 'demo-prod'}
resources:
  - ../../base
images:
  - name: traefik/whoami
    newTag: ${tag}`

const makeArgoAppYaml = (ignoreReplicas = false) => `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: demo-prod
  namespace: argocd
spec:
  project: default
  source:
    repoURL: ${LAB_LOCAL_GIT_IN_CLUSTER}
    targetRevision: main
    path: lab/gitops/overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: demo-prod${ignoreReplicas ? `
  ignoreDifferences:
    - group: apps
      kind: Deployment
      name: demo-web
      jsonPointers:
        - /spec/replicas` : ''}
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true${ignoreReplicas ? '\n      - RespectIgnoreDifferences=true' : ''}`

const HPA_APP = { argoYaml: makeArgoAppYaml(true) }

const makeIngressYaml = (
  name = 'demo-web-ingress',
  namespace = 'demo-prod',
  host = 'prod.localhost',
  serviceName = 'demo-web-svc',
) => `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ${name}
  namespace: ${namespace}
spec:
  rules:
    - host: ${host}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: ${serviceName}
                port:
                  number: 80`

const makeCanaryRouteYaml = (weight: number) => `apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: demo-web-canary
  namespace: demo-prod
spec:
  parentRefs:
    - name: demo-gateway
  hostnames:
    - prod.localhost
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /
      backendRefs:
        - name: demo-web-stable
          port: 80
          weight: ${100 - weight}${weight ? `
        - name: demo-web-canary
          port: 80
          weight: ${weight}` : ''}`

const makeServiceYaml = (
  name = 'demo-web-svc',
  namespace = 'demo-prod',
  selectorApp = 'demo-web',
) => `apiVersion: v1
kind: Service
metadata:
  name: ${name}
  namespace: ${namespace}
spec:
  type: ClusterIP
  selector:
    app: ${selectorApp}
  ports:
    - port: 80
      targetPort: 80`

const makeDeploymentYaml = (
  replicas: number,
  tag = 'v1.10',
  options?: {
    name?: string
    namespace?: string
    appLabel?: string
    configRef?: string
    maxSurge?: number
  },
) => {
  const name = options?.name ?? 'demo-web'
  const namespace = options?.namespace ?? 'demo-prod'
  const appLabel = options?.appLabel ?? name
  const strategyBlock =
    options?.maxSurge !== undefined
      ? `
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: ${options.maxSurge}
      maxUnavailable: 0`
      : ''
  const envFromBlock = options?.configRef
    ? `
          envFrom:
            - configMapRef:
                name: ${options.configRef}`
    : ''

  return `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
  namespace: ${namespace}
spec:
  replicas: ${replicas}${strategyBlock}
  selector:
    matchLabels:
      app: ${appLabel}
  template:
    metadata:
      labels:
        app: ${appLabel}
    spec:
      containers:
        - name: web
          image: traefik/whoami:${tag}
          resources:
            requests:
              cpu: 20m
          ports:
            - containerPort: 80${envFromBlock}
          readinessProbe:
            httpGet:
              path: /health
              port: 80
            initialDelaySeconds: 2
            periodSeconds: 3`
}

const makeReplicaSetYaml = (
  desired: number,
  ready: number,
  hash = '7f9c8b4d',
  name = 'demo-web',
  namespace = 'demo-prod',
) => `apiVersion: apps/v1
kind: ReplicaSet
metadata:
  name: ${name}-${hash}
  namespace: ${namespace}
  ownerReferences:
    - kind: Deployment
      name: ${name}
status:
  replicas: ${desired}
  readyReplicas: ${ready}
  availableReplicas: ${ready}`

const makePodYaml = (
  name: string,
  phase: 'Running' | 'Pending' | 'Terminating' | 'CrashLoopBackOff',
  ready: boolean,
  nodeName: string,
  tag = 'v1.10',
  namespace = 'demo-prod',
  appLabel = 'demo-web',
) => `apiVersion: v1
kind: Pod
metadata:
  name: ${name}
  namespace: ${namespace}${phase === 'Terminating' ? '\n  deletionTimestamp: "2026-01-01T00:00:00Z"' : ''}
  labels:
    app: ${appLabel}
spec:
  nodeName: ${nodeName}
  containers:
    - name: web
      image: traefik/whoami:${tag}
status:
  phase: ${phase === 'Pending' ? phase : 'Running'}${phase === 'CrashLoopBackOff' ? `
  containerStatuses:
    - name: web
      state:
        waiting:
          reason: CrashLoopBackOff` : ''}
  conditions:
    - type: Ready
      status: "${ready ? 'True' : 'False'}"`

const makeHpaYaml = (
  currentCpu: number,
  currentReplicas: number,
  desiredReplicas: number,
) => `apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: demo-web-hpa
  namespace: demo-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: demo-web
  minReplicas: 2
  maxReplicas: 6
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
status:
  currentMetrics:
    - type: Resource
      resource:
        name: cpu
        current:
          averageUtilization: ${currentCpu}
  currentReplicas: ${currentReplicas}
  desiredReplicas: ${desiredReplicas}`

const makeConfigMapYaml = (portValue: string, appName = 'demo-web') => `apiVersion: v1
kind: ConfigMap
metadata:
  name: demo-web-config
  namespace: demo-prod
data:
  WHOAMI_PORT_NUMBER: "${portValue}"
  WHOAMI_NAME: "${appName}"`

// Shared spatial coordinates keep the 3D topology uncluttered across steps and scenarios.
const POS = {
  git: [-6.35, 0.8, -4.65] as [number, number, number],
  argocd: [-2.15, 0.8, -3.55] as [number, number, number],
  hpa: [1.45, 0.8, -4.85] as [number, number, number],
  configmap: [5.15, 0.6, -3.45] as [number, number, number],
  ingress: [-4.45, 0.7, 3.25] as [number, number, number],
  service: [-1.55, 0.6, 1.55] as [number, number, number],
  deployment: [0.05, 0.9, -0.95] as [number, number, number],
  replicaset: [2.95, 0.7, -0.15] as [number, number, number],
  pod1: [6.65, 0.5, -1.55] as [number, number, number],
  pod2: [6.65, 0.5, 1.75] as [number, number, number],
  pod3: [6.65, 0.5, -3.8] as [number, number, number],
  pod4: [6.65, 0.5, 3.4] as [number, number, number],
}

function baseControlNodes(
  gitHealth: ResourceHealth,
  argoHealth: ResourceHealth,
  options?: {
    gitTag?: string
    gitSummary?: string
    gitYaml?: string
    argoSummary?: string
    argoYaml?: string
    argoMetrics?: string
  },
): ClusterNode[] {
  return [
    {
      id: 'git-repo',
      name: 'gitops/prod',
      kind: 'git',
      namespace: 'github/main',
      position: POS.git,
      health: gitHealth,
      imageTag: options?.gitTag ?? 'v1.10',
      summary:
        options?.gitSummary ??
        '클러스터의 목표 상태(Desired State)를 선언한 Git 저장소입니다. 모든 변경은 이 커밋에서 출발합니다.',
      yaml: options?.gitYaml ?? YAML_GIT_COMMIT,
    },
    {
      id: 'argocd-ctrl',
      name: 'argocd-controller',
      kind: 'argocd',
      namespace: 'argocd',
      position: POS.argocd,
      health: argoHealth,
      metrics: options?.argoMetrics,
      summary:
        options?.argoSummary ??
        'Git 저장소와 실제 클러스터 상태를 주기적으로 비교해 차이가 발생하면 자동으로 동기화(Sync)합니다.',
      yaml: options?.argoYaml ?? makeArgoAppYaml(),
    },
  ]
}

function steadyDataPlaneNodes(replicas = 2, tag = 'v1.10', promoted = false): ClusterNode[] {
  const app = promoted ? 'demo-web-stable' : 'demo-web'
  const service = promoted ? app : 'demo-web-svc'
  const hash = promoted ? '8b4d2a1c' : '7f9c8b4d'
  return [
    {
      id: 'ing-web',
      name: promoted ? 'demo-web-canary' : 'demo-web-ingress',
      kind: 'ingress',
      apiKind: promoted ? 'HTTPRoute' : undefined,
      namespace: 'demo-prod',
      position: POS.ingress,
      health: 'synced',
      summary: '외부 HTTP 요청(prod.localhost)을 받아 내부 Service로 라우팅하는 진입점입니다.',
      yaml: promoted ? makeCanaryRouteYaml(0) : makeIngressYaml(),
    },
    {
      id: 'svc-web',
      name: service,
      kind: 'service',
      namespace: 'demo-prod',
      position: POS.service,
      health: 'synced',
      summary: `app=${app} 라벨이 일치하는 Ready Pod를 백엔드로 사용합니다.`,
      yaml: makeServiceYaml(service, 'demo-prod', app),
    },
    {
      id: 'dep-web',
      name: app,
      kind: 'deployment',
      namespace: 'demo-prod',
      position: POS.deployment,
      health: 'synced',
      replicas: `${replicas}/${replicas}`,
      imageTag: tag,
      summary: '선언된 레플리카 수와 롤링 업데이트 전략을 관리하는 상위 워크로드 컨트롤러입니다.',
      yaml: makeDeploymentYaml(replicas, tag, { name: app }),
    },
    {
      id: 'rs-web',
      name: `${app}-${hash}`,
      kind: 'replicaset',
      namespace: 'demo-prod',
      position: POS.replicaset,
      health: 'synced',
      replicas: `${replicas}/${replicas}`,
      summary: 'Deployment가 생성한 하위 컨트롤러로, 실제 Pod 개수 유지를 직접 책임집니다.',
      yaml: makeReplicaSetYaml(replicas, replicas, hash, app),
    },
  ]
}

function makePodNode(
  id: string,
  name: string,
  position: [number, number, number],
  health: ResourceHealth,
  phase: 'Running' | 'Pending' | 'Terminating' | 'CrashLoopBackOff',
  nodeName: string,
  summary: string,
  options?: { tag?: string; namespace?: string; metrics?: string; appLabel?: string },
): ClusterNode {
  const tag = options?.tag ?? 'v1.10'
  const namespace = options?.namespace ?? 'demo-prod'
  return {
    id,
    name,
    kind: 'pod',
    namespace,
    position,
    health,
    imageTag: tag,
    metrics: options?.metrics,
    summary,
    yaml: makePodYaml(name, phase, health === 'synced' || health === 'out-of-sync', nodeName, tag, namespace, options?.appLabel),
  }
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

const GITOPS_BOOTSTRAP_SCENARIO: Scenario = {
    id: 'gitops-bootstrap',
    title: 'GitOps 초기 세팅 & 자동 Sync',
    subtitle: '로컬 Git 서버 커밋이 Argo CD를 통해 클러스터 리소스로 실현되는 과정',
    badge: 'Bootstrap',
    category: 'GitOps',
    difficulty: 'Basic',
    steps: [
      {
        id: 'boot-1',
        title: '로컬 Git 서버 · Argo CD 설치 및 Application 등록',
        command: `${LAB_GITOPS_UP} &&\n${LAB_KUBECTL} apply -f lab/gitops/argocd/application-prod.yaml`,
        labSection: 'gitops',
        highlightNote: 'gitops-up.sh가 클러스터 안에 로컬 Git 서버(:30080)를 띄우고 main 브랜치로 초기 매니페스트를 자동 푸시합니다.',
        description:
          '외부에서 실행되는 CI 러너와 달리 Argo CD 컨트롤러는 클러스터 내부에서 동작하며, 로컬 Git 서버의 overlays/prod 경로를 Pull 방식으로 읽어 클러스터와의 차이(OutOfSync)를 감지합니다.',
        gitOpsStatus: 'OutOfSync',
        nodes: baseControlNodes('synced', 'out-of-sync'),
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true, label: 'Fetch Manifests' },
        ],
        eventLog: [
          '16:00:01 gitops/prod: commit 94f2a1d (replicas=2, tag=v1.10)',
          '16:00:03 argocd-controller: Application demo-prod status -> OutOfSync',
          '16:00:03 argocd-controller: automated sync policy triggered',
        ],
      },
      {
        id: 'boot-2',
        title: 'Argo CD가 Ingress · Service · Deployment 적용',
        command: `${LAB_SYNC_STATUS} -w`,
        labSection: 'gitops',
        highlightNote: 'SYNC STATUS가 Synced, HEALTH STATUS가 Healthy가 되면 Ctrl+C로 관찰을 종료하세요.',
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
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'syncing',
            summary: 'ClusterIP를 할당받았으나 아직 Ready 상태의 Endpoint Pod를 기다리는 중입니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'syncing',
            replicas: '0/2',
            imageTag: 'v1.10',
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
        title: 'Pod 2개 Ready · Synced 및 Healthy 확인',
        command: LAB_REQUEST,
        labSection: 'gitops',
        description:
          '두 Pod가 /health 프로브를 통과해 Ready가 되었습니다. Argo CD는 적용된 설정을 Synced로, 준비된 앱을 Healthy로 평가합니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          ...steadyDataPlaneNodes(2),
          makePodNode(
            'pod-1',
            'demo-web-7f9c8b4d-ax92k',
            POS.pod1,
            'synced',
            'Running',
            'k3d-agent-0',
            'k3d-agent-0 노드에 배치되어 ReadinessProbe(200 OK)를 통과한 실행 중 Pod입니다.',
            { metrics: 'Ready' },
          ),
          makePodNode(
            'pod-2',
            'demo-web-7f9c8b4d-m4p1z',
            POS.pod2,
            'synced',
            'Running',
            'k3d-agent-1',
            'k3d-agent-1 노드에 배치되어 트래픽을 정상 처리 중인 두 번째 Pod입니다.',
            { metrics: 'Ready' },
          ),
        ],
        edges: STEADY_EDGES,
        eventLog: [
          '16:00:09 kubelet: Pod demo-web-7f9c8b4d-ax92k ReadinessProbe succeeded',
          '16:00:10 kubelet: Pod demo-web-7f9c8b4d-m4p1z ReadinessProbe succeeded',
          '16:00:11 argocd-controller: Synced & Healthy (revision 94f2a1d)',
        ],
      },
    ],
  }

const POD_SELF_HEAL_SCENARIO: Scenario = {
    id: 'pod-self-heal',
    title: 'Pod 장애 주입 & Kubernetes 자가치유',
    subtitle: 'Pod 삭제 시 백엔드 갱신과 ReplicaSet 자동 복구 흐름',
    badge: 'Self-Heal',
    category: 'Resilience',
    difficulty: 'Basic',
    steps: [
      {
        id: 'heal-1',
        title: '기본 웹앱 배포 및 정상 상태 확인 (2/2 Ready)',
        command: `${LAB_DEPLOY}`,
        labSection: 'kubernetes',
        highlightNote: '아직 demo-prod 앱을 안 띄웠다면 위 명령이 배포부터 상태 확인까지 한 번에 진행합니다.',
        description:
          '두 Pod가 모두 Ready 상태입니다. Ingress 규칙이 Service를 참조하고 컨트롤러가 준비된 백엔드로 요청을 보냅니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          ...steadyDataPlaneNodes(2),
          makePodNode(
            'pod-1',
            'demo-web-7f9c8b4d-ax92k',
            POS.pod1,
            'synced',
            'Running',
            'k3d-agent-0',
            'k3d-agent-0에서 정상 서빙 중인 Pod입니다.',
            { metrics: 'Ready' },
          ),
          makePodNode(
            'pod-2',
            'demo-web-7f9c8b4d-m4p1z',
            POS.pod2,
            'synced',
            'Running',
            'k3d-agent-1',
            'k3d-agent-1에서 정상 서빙 중인 Pod입니다.',
            { metrics: 'Ready' },
          ),
        ],
        edges: STEADY_EDGES,
        eventLog: [
          '16:05:00 endpoints/demo-web-svc: 2 ready addresses (10.42.1.8, 10.42.2.5)',
          '16:05:02 curl http://prod.localhost -> 200 OK',
        ],
      },
      {
        id: 'heal-2',
        title: 'Pod 1개 삭제 (종료와 트래픽 전환)',
        command: `${LAB_DELETE_POD} &&\n${LAB_PROD} get pods -l app=demo-web -w`,
        labSection: 'kubernetes',
        highlightNote: '삭제 직후 새 Pod가 올라와 2/2 Running이 되는 모습을 보고 Ctrl+C로 나오세요.',
        description:
          'm4p1z Pod가 Terminating 상태가 되자 EndpointSlice의 해당 엔드포인트가 종료 중으로 표시됩니다. 일반적으로 새 요청은 남은 Ready Pod로 가며, 기존 연결이 어떻게 종료되는지는 데이터 플레인과 앱에 따라 달라집니다.',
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
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: '백엔드 상태가 반영되면 새 요청은 남은 Ready Pod에 전달됩니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'degraded',
            replicas: '1/2',
            imageTag: 'v1.10',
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
          makePodNode(
            'pod-1',
            'demo-web-7f9c8b4d-ax92k',
            POS.pod1,
            'synced',
            'Running',
            'k3d-agent-0',
            '유일하게 남은 정상 Pod로 전체 트래픽을 받아 처리 중입니다.',
            { metrics: '100% Traffic' },
          ),
          makePodNode(
            'pod-2',
            'demo-web-7f9c8b4d-m4p1z',
            POS.pod2,
            'terminating',
            'Terminating',
            'k3d-agent-1',
            'SIGTERM을 받고 종료 중인 Pod입니다. Service 엔드포인트에서 제거되었습니다.',
            { metrics: 'SIGTERM' },
          ),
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
        command: `${LAB_PROD} get events --sort-by=.lastTimestamp | tail -n 10`,
        labSection: 'kubernetes',
        description:
          'ReplicaSet이 새로 만든 q8v7n Pod가 ReadinessProbe를 통과해 Service에 편입되었습니다. 별도 개입 없이 2/2 정상 상태로 자가치유되었습니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          ...steadyDataPlaneNodes(2),
          makePodNode(
            'pod-1',
            'demo-web-7f9c8b4d-ax92k',
            POS.pod1,
            'synced',
            'Running',
            'k3d-agent-0',
            'k3d-agent-0에서 계속 무중단 서빙 중인 Pod입니다.',
            { metrics: 'Ready' },
          ),
          makePodNode(
            'pod-2',
            'demo-web-7f9c8b4d-q8v7n',
            POS.pod2,
            'synced',
            'Running',
            'k3d-agent-1',
            'ReplicaSet 자가치유로 새로 기동되어 Ready 상태가 된 교체 Pod입니다.',
            { metrics: 'New · Ready' },
          ),
        ],
        edges: STEADY_EDGES,
        eventLog: [
          '16:05:19 kubelet: Started container web in demo-web-7f9c8b4d-q8v7n',
          '16:05:21 endpoints/demo-web-svc: added 10.42.2.12 (2/2 Ready)',
          '16:05:21 status: Cluster self-healed with zero dropped requests',
        ],
      },
    ],
  }

const DRIFT_RECOVERY_SCENARIO: Scenario = {
    id: 'drift-recovery',
    title: '수동 변경 Drift 감지 & Argo CD 자동 원복',
    subtitle: 'kubectl 수동 조작 시 GitOps가 선언 상태로 강제 회귀(selfHeal)하는 원리',
    badge: 'GitOps Drift',
    category: 'GitOps',
    difficulty: 'Basic',
    steps: [
      {
        id: 'drift-1',
        title: '터미널에서 수동으로 replicas=4 스케일 변경 (Drift 발생)',
        command: `${LAB_SCALE_DRIFT} &&\n${LAB_PROD} get deployment demo-web`,
        labSection: 'gitops',
        highlightNote: '사전 준비: GitOps 초기 세팅 시나리오의 Application(demo-prod)이 Synced 상태여야 selfHeal이 작동합니다.',
        description:
          '누군가 Git 커밋 없이 kubectl로 직접 replicas를 4로 올렸습니다. Argo CD는 Git(replicas=2)과 비교해 OutOfSync를 표시합니다.',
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
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: '임시로 4개 Pod 모두로 트래픽을 분산하고 있습니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'out-of-sync',
            replicas: '4/2 (Drift)',
            imageTag: 'v1.10',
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
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', '기존 정상 Pod #1'),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-q8v7n', POS.pod2, 'synced', 'Running', 'k3d-agent-1', '기존 정상 Pod #2'),
          makePodNode(
            'pod-3',
            'demo-web-7f9c8b4d-t2k9w',
            POS.pod3,
            'out-of-sync',
            'Running',
            'k3d-agent-0',
            'Git에 정의되지 않은 수동 스케일아웃 Pod #3 (정리 대상)',
            { metrics: 'Drift' },
          ),
          makePodNode(
            'pod-4',
            'demo-web-7f9c8b4d-z7x3m',
            POS.pod4,
            'out-of-sync',
            'Running',
            'k3d-agent-1',
            'Git에 정의되지 않은 수동 스케일아웃 Pod #4 (정리 대상)',
            { metrics: 'Drift' },
          ),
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
        command: `${LAB_SYNC_STATUS} -o custom-columns='NAME:.metadata.name,SYNC:.status.sync.status,HEALTH:.status.health.status' &&\n${LAB_PROD} get deployment demo-web -w`,
        labSection: 'gitops',
        highlightNote: 'selfHeal이 개입해 READY가 2/2로 돌아오면 Ctrl+C를 누르세요.',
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
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: '종료 중인 Pod 2개를 Endpoint에서 제외합니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'syncing',
            replicas: '2/2',
            imageTag: 'v1.10',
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
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', '유지되는 정상 Pod #1'),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-q8v7n', POS.pod2, 'synced', 'Running', 'k3d-agent-1', '유지되는 정상 Pod #2'),
          makePodNode(
            'pod-3',
            'demo-web-7f9c8b4d-t2k9w',
            POS.pod3,
            'terminating',
            'Terminating',
            'k3d-agent-0',
            'selfHeal 스케일다운으로 종료 중인 Pod #3',
            { metrics: 'Prune' },
          ),
          makePodNode(
            'pod-4',
            'demo-web-7f9c8b4d-z7x3m',
            POS.pod4,
            'terminating',
            'Terminating',
            'k3d-agent-1',
            'selfHeal 스케일다운으로 종료 중인 Pod #4',
            { metrics: 'Prune' },
          ),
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
        title: 'Git 커밋으로 정식 스케일 변경 → 다시 원복하기',
        command: `${LAB_GIT_CLONE_AND_PUSH_3}\n${LAB_SYNC_REFRESH} &&\n${LAB_PROD} get deployment demo-web -w`,
        labSection: 'gitops',
        highlightNote: '지속적으로 값을 바꾸려면 Git에 커밋·푸시합니다. 실험 후에는 ~/k8s-gitops-repo에서 git revert HEAD --no-edit && git push origin main 으로 되돌리세요.',
        description:
          'Argo CD가 관리하는 Deployment를 영구적으로 늘리려면 Git 저장소의 patch-replicas.yaml을 수정해 커밋·푸시합니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          ...steadyDataPlaneNodes(2),
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', 'Git 선언과 일치하는 정상 Pod #1'),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-q8v7n', POS.pod2, 'synced', 'Running', 'k3d-agent-1', 'Git 선언과 일치하는 정상 Pod #2'),
        ],
        edges: STEADY_EDGES,
        eventLog: [
          '16:10:11 argocd-controller: Sync succeeded, status -> Synced & Healthy',
          '16:10:12 audit: Manual drift reverted automatically without downtime',
        ],
      },
    ],
  }
const ROLLING_UPDATE_SCENARIO: Scenario = {
    id: 'rolling-update-rollback',
    title: '롤링 업데이트 & 롤백',
    subtitle: '새 버전 이미지 배포, 실패 시 기존 Pod 보호 및 rollout undo 롤백 과정',
    badge: 'Rolling',
    category: 'Release',
    difficulty: 'Basic',
    steps: [
      {
        id: 'roll-1',
        title: 'v1.11.0 이미지로 무중단 롤링 업데이트',
        command: labImageRollout(LAB_NEXT_IMAGE),
        labSection: 'image-rollout',
        highlightNote: 'Argo CD Application(demo-prod)을 연결해 둔 상태라면 selfHeal이 이미지를 v1.10으로 되돌리므로 먼저 Argo CD Application을 잠시 지우거나(--ignore-not-found) Kubernetes 기본 배포 상태에서 실습하세요.',
        description:
          '컨테이너 이미지 태그를 v1.10에서 v1.11.0으로 바꾸면 Deployment가 새 ReplicaSet을 만들고 새 Pod가 Ready 될 때까지 기존 Pod를 유지합니다. 실무 GitOps에서는 CI(BuildKit 등)가 새 이미지를 레지스트리(Docker Hub/Harbor)에 푸시한 뒤 Git의 이미지 태그를 올리면 이 롤아웃이 자동으로 시작됩니다.',
        gitOpsStatus: 'Progressing',
        nodes: [
          ...baseControlNodes('synced', 'syncing', {
            gitTag: 'v1.11.0',
            gitYaml: makeGitManifest('overlays/prod', 'v1.11.0', 'release bump to v1.11.0'),
          }),
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'synced',
            summary: '기존 정상 Pod 2개로의 외부 유입을 유지합니다.',
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: 'ReadinessProbe를 통과한 Pod에만 트래픽을 보냅니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'syncing',
            replicas: '2/2 (Surge +1)',
            imageTag: 'v1.11.0',
            summary: 'maxSurge: 1, maxUnavailable: 0 전략으로 기존 Pod를 유지한 채 새 버전을 먼저 띄웁니다.',
            yaml: makeDeploymentYaml(2, 'v1.11.0', { maxSurge: 1 }),
          },
          {
            id: 'rs-old',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.35, 0.7, -1.6],
            health: 'synced',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: '안정적인 v1.10 구버전 ReplicaSet. 신규 Pod가 Ready 될 때까지 축소되지 않습니다.',
            yaml: makeReplicaSetYaml(2, 2, '7f9c8b4d'),
          },
          {
            id: 'rs-new',
            name: 'demo-web-9a3e1c2b',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.35, 0.7, 1.8],
            health: 'syncing',
            replicas: '0/1',
            imageTag: 'v1.11.0',
            summary: 'v1.11.0 배포를 위해 생성된 신규 ReplicaSet입니다.',
            yaml: makeReplicaSetYaml(1, 0, '9a3e1c2b'),
          },
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', [6.5, 0.5, -2.8], 'synced', 'Running', 'k3d-agent-0', '무중단 서빙 중인 v1.10 Pod #1'),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-m4p1z', [6.5, 0.5, -0.8], 'synced', 'Running', 'k3d-agent-1', '무중단 서빙 중인 v1.10 Pod #2'),
          makePodNode('pod-new-1', 'demo-web-9a3e1c2b-k2r7v', [6.5, 0.5, 1.8], 'syncing', 'Pending', 'k3d-agent-0', '새 v1.11.0 이미지를 풀링하고 시작 중인 Surge Pod입니다.', {
            tag: 'v1.11.0',
            metrics: 'ContainerCreating',
          }),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true, label: 'v1.11.0' },
          { id: 'e-argo-dep', from: 'argocd-ctrl', to: 'dep-web', kind: 'gitops', active: true, label: 'Rollout' },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true },
          { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true },
          { id: 'e-svc-pod2', from: 'svc-web', to: 'pod-2', kind: 'traffic', active: true },
          { id: 'e-dep-rs-old', from: 'dep-web', to: 'rs-old', kind: 'owns', active: true },
          { id: 'e-dep-rs-new', from: 'dep-web', to: 'rs-new', kind: 'owns', active: true },
          { id: 'e-rs-old-1', from: 'rs-old', to: 'pod-1', kind: 'owns', active: true },
          { id: 'e-rs-old-2', from: 'rs-old', to: 'pod-2', kind: 'owns', active: true },
          { id: 'e-rs-new-1', from: 'rs-new', to: 'pod-new-1', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:20:01 gitops/prod: commit c81e90f (tag=v1.11.0)',
          '16:20:03 deployment/demo-web: Created ReplicaSet demo-web-9a3e1c2b',
          '16:20:04 deployment/demo-web: Scaled up demo-web-9a3e1c2b to 1 (maxSurge=1)',
        ],
      },
      {
        id: 'roll-2',
        title: '불량 이미지 롤아웃 정지 — 기존 정상 Pod 보호 확인',
        command: `${LAB_PROD} set image deployment/demo-web web=${LAB_BROKEN_IMAGE} &&\nsleep 5 &&\n${LAB_PROD} get pods -l app=demo-web &&\n${LAB_REQUEST}`,
        labSection: 'image-rollout',
        highlightNote: '새 Pod는 ImagePullBackOff로 Ready가 되지 못하지만, 기존 v1.11.0 Pod가 살아있어 마지막 curl 요청이 계속 200 OK로 성공합니다.',
        description:
          '존재하지 않는 broken-tag로 업데이트하면 새 Pod가 실패해 Ready가 되지 못합니다. Kubernetes는 기존 정상 Pod를 내리지 않고 롤아웃을 안전하게 멈춥니다.',
        gitOpsStatus: 'Degraded',
        nodes: [
          ...baseControlNodes('synced', 'degraded', {
            gitTag: 'broken-tag',
            gitYaml: makeGitManifest('overlays/prod', 'broken-tag', 'broken revision'),
            argoMetrics: 'ProgressingTimeout',
          }),
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'synced',
            summary: '정상 트래픽 200 OK가 유지되고 있습니다.',
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: 'Ready 실패 Pod를 Endpoint에서 자동 배제해 장애 전파를 막았습니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'degraded',
            replicas: '2/2 (Stalled)',
            imageTag: 'broken-tag',
            summary: '신규 ReplicaSet이 Ready되지 않아 롤아웃이 안전하게 일시 정지되었습니다.',
            yaml: makeDeploymentYaml(2, 'broken-tag', { maxSurge: 1 }),
          },
          {
            id: 'rs-old',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.35, 0.7, -1.6],
            health: 'synced',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: '서비스 무중단을 지키기 위해 정상 Pod 2개를 그대로 유지합니다.',
            yaml: makeReplicaSetYaml(2, 2, '7f9c8b4d'),
          },
          {
            id: 'rs-new',
            name: 'demo-web-9a3e1c2b',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.35, 0.7, 1.8],
            health: 'degraded',
            replicas: '0/1',
            imageTag: 'broken-tag',
            summary: '신규 Pod가 ImagePullBackOff/실패 상태라 추가 교체가 중단되었습니다.',
            yaml: makeReplicaSetYaml(1, 0, '9a3e1c2b'),
          },
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', [6.5, 0.5, -2.8], 'synced', 'Running', 'k3d-agent-0', '전체 트래픽의 50%를 안전하게 처리 중인 정상 Pod'),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-m4p1z', [6.5, 0.5, -0.8], 'synced', 'Running', 'k3d-agent-1', '전체 트래픽의 50%를 안전하게 처리 중인 정상 Pod'),
          makePodNode(
            'pod-new-1',
            'demo-web-9a3e1c2b-k2r7v',
            [6.5, 0.5, 1.8],
            'degraded',
            'CrashLoopBackOff',
            'k3d-agent-0',
            '이미지/프로브 실패로 Ready가 되지 못해 트래픽 유입이 차단된 상태입니다.',
            { tag: 'broken-tag', metrics: 'Probe Failed' },
          ),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-argo-dep', from: 'argocd-ctrl', to: 'dep-web', kind: 'gitops', active: false },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true },
          { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true, label: '50% Safe' },
          { id: 'e-svc-pod2', from: 'svc-web', to: 'pod-2', kind: 'traffic', active: true, label: '50% Safe' },
          { id: 'e-dep-rs-old', from: 'dep-web', to: 'rs-old', kind: 'owns', active: true },
          { id: 'e-dep-rs-new', from: 'dep-web', to: 'rs-new', kind: 'owns', active: true },
          { id: 'e-rs-old-1', from: 'rs-old', to: 'pod-1', kind: 'owns', active: true },
          { id: 'e-rs-old-2', from: 'rs-old', to: 'pod-2', kind: 'owns', active: true },
          { id: 'e-rs-new-1', from: 'rs-new', to: 'pod-new-1', kind: 'owns', active: false },
        ],
        eventLog: [
          '16:20:14 kubelet: Readiness probe / image pull failed for broken-tag',
          '16:20:16 endpoints/demo-web-svc: demo-web-9a3e1c2b-k2r7v excluded from load balancer',
          '16:20:18 argocd-controller: Health status -> Degraded (previous stable serving 100%)',
        ],
      },
      {
        id: 'roll-3',
        title: '이전 안정 리비전으로 롤백 (rollout undo)',
        command: `${LAB_PROD} rollout undo deployment/demo-web &&\n${LAB_ROLLOUT}`,
        labSection: 'image-rollout',
        description:
          'Deployment의 rollout undo를 실행하면 이전 ReplicaSet으로 다시 수렴시키며 불량 ReplicaSet을 축소합니다(GitOps 환경에서는 git revert로 같은 효과를 냅니다).',
        gitOpsStatus: 'Progressing',
        nodes: [
          ...baseControlNodes('synced', 'syncing', {
            gitTag: 'v1.10',
            gitYaml: makeGitManifest('overlays/prod', 'v1.10', 'reverted back to v1.10'),
          }),
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'synced',
            summary: '무중단 트래픽 흐름 유지 중입니다.',
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: '정상 Pod 2개만 Endpoint로 유지합니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'syncing',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: '롤백 명령에 따라 이전 Pod Template으로 되돌리고 있습니다.',
            yaml: makeDeploymentYaml(2, 'v1.10', { maxSurge: 1 }),
          },
          {
            id: 'rs-old',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.35, 0.7, -1.6],
            health: 'synced',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: '재활성화된 안정 리비전 ReplicaSet입니다.',
            yaml: makeReplicaSetYaml(2, 2, '7f9c8b4d'),
          },
          {
            id: 'rs-new',
            name: 'demo-web-9a3e1c2b',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.35, 0.7, 1.8],
            health: 'terminating',
            replicas: '0/0',
            imageTag: 'broken-tag',
            summary: '불량 리비전 ReplicaSet이 0으로 스케일다운되고 있습니다.',
            yaml: makeReplicaSetYaml(0, 0, '9a3e1c2b'),
          },
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', [6.5, 0.5, -2.8], 'synced', 'Running', 'k3d-agent-0', '안정 서빙 중인 v1.10 Pod #1'),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-m4p1z', [6.5, 0.5, -0.8], 'synced', 'Running', 'k3d-agent-1', '안정 서빙 중인 v1.10 Pod #2'),
          makePodNode(
            'pod-new-1',
            'demo-web-9a3e1c2b-k2r7v',
            [6.5, 0.5, 1.8],
            'terminating',
            'Terminating',
            'k3d-agent-0',
            '롤백으로 인해 정리 중인 실패 Pod입니다.',
            { tag: 'broken-tag', metrics: 'Rollback' },
          ),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true, label: 'Revert v1.10' },
          { id: 'e-argo-dep', from: 'argocd-ctrl', to: 'dep-web', kind: 'gitops', active: true, label: 'Rollback' },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true },
          { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true },
          { id: 'e-svc-pod2', from: 'svc-web', to: 'pod-2', kind: 'traffic', active: true },
          { id: 'e-dep-rs-old', from: 'dep-web', to: 'rs-old', kind: 'owns', active: true },
          { id: 'e-dep-rs-new', from: 'dep-web', to: 'rs-new', kind: 'owns', active: false },
          { id: 'e-rs-old-1', from: 'rs-old', to: 'pod-1', kind: 'owns', active: true },
          { id: 'e-rs-old-2', from: 'rs-old', to: 'pod-2', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:21:02 deployment/demo-web: rolled back to previous revision',
          '16:21:05 deployment/demo-web: Scaled down demo-web-9a3e1c2b to 0',
        ],
      },
      {
        id: 'roll-4',
        title: '안정 버전 복원 & 원래 v1.10으로 마무리',
        command: `${labImageRollout(LAB_IMAGE)} &&\n${LAB_REQUEST}`,
        labSection: 'image-rollout',
        description:
          '불량 Pod가 제거되고 정상 리비전으로 복구되었습니다. 다음 시나리오를 위해 이미지를 기본 v1.10으로 맞춰 둡니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          ...steadyDataPlaneNodes(2),
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', '무중단 정상 서빙 Pod #1', { metrics: '0% Err' }),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-m4p1z', POS.pod2, 'synced', 'Running', 'k3d-agent-1', '무중단 정상 서빙 Pod #2', { metrics: '0% Err' }),
        ],
        edges: STEADY_EDGES,
        eventLog: [
          '16:21:09 kubelet: Removed demo-web-9a3e1c2b-k2r7v',
          '16:21:10 argocd-controller: Application demo-prod Synced & Healthy (v1.10)',
        ],
      },
    ],
  }
const CONFIG_CRASHLOOP_SCENARIO: Scenario = {
    id: 'config-crashloop',
    title: 'ConfigMap 오류 & 장애 복구',
    subtitle: '잘못된 ConfigMap 반영 시 CrashLoop 격리 및 정상 설정 적용으로 복구되는 과정',
    badge: 'Config Fault',
    category: 'Resilience',
    difficulty: 'Intermediate',
    steps: [
      {
        id: 'cfg-1',
        title: '잘못된 설정(WHOAMI_PORT_NUMBER="invalid") 배포',
        command: `${LAB_KUBECTL} apply -f lab/gitops/experiments/config-fault/configmap-bad.yaml -f lab/gitops/experiments/config-fault/deployment.yaml &&\n${LAB_PROD} rollout restart deployment/demo-web`,
        labSection: 'config-fault',
        highlightNote: 'Argo CD Application(demo-prod)을 연결해 둔 상태라면 테스트 전에 Application을 잠시 삭제해 selfHeal 간섭을 막으세요.',
        description:
          'ConfigMap에 숫자가 아닌 값을 넣고 Pod를 재시작해 롤아웃을 시작합니다. envFrom으로 주입된 환경 변수는 새 컨테이너가 시작할 때 읽힙니다.',
        gitOpsStatus: 'Progressing',
        nodes: [
          ...baseControlNodes('synced', 'syncing'),
          {
            id: 'cfg-web',
            name: 'demo-web-config',
            kind: 'configmap',
            namespace: 'demo-prod',
            position: POS.configmap,
            health: 'out-of-sync',
            metrics: 'PORT="invalid"',
            summary: '잘못된 WHOAMI_PORT_NUMBER 값이 기록된 ConfigMap입니다.',
            yaml: makeConfigMapYaml('invalid'),
          },
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'synced',
            summary: '기존 정상 Pod로 트래픽을 유지 중입니다.',
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: '정상 Pod Endpoint를 유지합니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'syncing',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: '새 ConfigMap을 마운트한 Pod 교체를 시작합니다.',
            yaml: makeDeploymentYaml(2, 'v1.10', { configRef: 'demo-web-config', maxSurge: 1 }),
          },
          {
            id: 'rs-web',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: POS.replicaset,
            health: 'syncing',
            replicas: '2/2',
            summary: '신규 설정 적용 Pod를 스케줄링 중입니다.',
            yaml: makeReplicaSetYaml(2, 2),
          },
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', '이전 정상 설정을 메모리에 들고 서빙 중인 Pod'),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-m4p1z', POS.pod2, 'synced', 'Running', 'k3d-agent-1', '이전 정상 설정으로 서빙 중인 Pod'),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true, label: 'Bad Config' },
          { id: 'e-argo-cfg', from: 'argocd-ctrl', to: 'cfg-web', kind: 'gitops', active: true, label: 'Apply ConfigMap' },
          { id: 'e-cfg-dep', from: 'cfg-web', to: 'dep-web', kind: 'owns', active: true },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true },
          { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true },
          { id: 'e-svc-pod2', from: 'svc-web', to: 'pod-2', kind: 'traffic', active: true },
          { id: 'e-dep-rs', from: 'dep-web', to: 'rs-web', kind: 'owns', active: true },
          { id: 'e-rs-pod1', from: 'rs-web', to: 'pod-1', kind: 'owns', active: true },
          { id: 'e-rs-pod2', from: 'rs-web', to: 'pod-2', kind: 'owns', active: true },
        ],
        eventLog: [
          '17:00:01 argocd-controller: Updated ConfigMap demo-web-config (WHOAMI_PORT_NUMBER="invalid")',
          '17:00:03 deployment/demo-web: Rolling restart initiated',
        ],
      },
      {
        id: 'cfg-2',
        title: 'CrashLoopBackOff 격리 — 생존 Pod가 트래픽 전담',
        command: `${LAB_PROD} get pods -l app=demo-web &&\n${LAB_PROD} logs -l app=demo-web --tail=5`,
        labSection: 'config-fault',
        description:
          '불량 ConfigMap을 읽은 새 Pod(f2z6y)가 부팅 직후 CrashLoopBackOff에 빠집니다. 하지만 Ready가 되지 않아 Service는 정상 Pod(ax92k)로 트래픽을 우회합니다.',
        gitOpsStatus: 'Degraded',
        nodes: [
          ...baseControlNodes('synced', 'degraded'),
          {
            id: 'cfg-web',
            name: 'demo-web-config',
            kind: 'configmap',
            namespace: 'demo-prod',
            position: POS.configmap,
            health: 'degraded',
            metrics: 'ParseError',
            summary: '파싱 불가능한 WHOAMI_PORT_NUMBER="invalid" 값이 원인입니다.',
            yaml: makeConfigMapYaml('invalid'),
          },
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'synced',
            summary: '외부 유입 요청을 Service로 정상 전달합니다.',
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: 'CrashLoop Pod를 Endpoint에서 배제하고 생존 Pod로만 트래픽을 보냅니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'degraded',
            replicas: '1/2',
            imageTag: 'v1.10',
            summary: '신규 Pod 실패로 Degraded 상태입니다.',
            yaml: makeDeploymentYaml(2, 'v1.10', { configRef: 'demo-web-config', maxSurge: 1 }),
          },
          {
            id: 'rs-web',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: POS.replicaset,
            health: 'degraded',
            replicas: '1/2',
            summary: '교체 Pod가 크래시 루프에 걸려 1/2 상태에 멈췄습니다.',
            yaml: makeReplicaSetYaml(2, 1),
          },
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', '구 ConfigMap으로 정상 서빙하며 전체 트래픽을 보호하는 Pod', {
            metrics: '100% Fallback',
          }),
          makePodNode(
            'pod-bad',
            'demo-web-6b2c1d9e-f2z6y',
            POS.pod2,
            'degraded',
            'CrashLoopBackOff',
            'k3d-agent-1',
            'Error: invalid WHOAMI_PORT_NUMBER "invalid" 로 인해 재시작 루프에 빠진 Pod입니다.',
            { metrics: 'CrashLoop (3x)' },
          ),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-argo-cfg', from: 'argocd-ctrl', to: 'cfg-web', kind: 'gitops', active: false },
          { id: 'e-cfg-dep', from: 'cfg-web', to: 'dep-web', kind: 'owns', active: true },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true },
          { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true, label: '100% Safe' },
          { id: 'e-dep-rs', from: 'dep-web', to: 'rs-web', kind: 'owns', active: true },
          { id: 'e-rs-pod1', from: 'rs-web', to: 'pod-1', kind: 'owns', active: true },
          { id: 'e-rs-bad', from: 'rs-web', to: 'pod-bad', kind: 'owns', active: false },
        ],
        eventLog: [
          '17:00:08 kubelet: Back-off restarting failed container web (exit code 1)',
          '17:00:09 endpoints/demo-web-svc: keeping only healthy endpoint 10.42.1.8',
        ],
      },
      {
        id: 'cfg-3',
        title: '정상 설정(WHOAMI_PORT_NUMBER="80") 적용 & Pod 재시작',
        command: `${LAB_KUBECTL} apply -f lab/gitops/experiments/config-fault/configmap-good.yaml &&\n${LAB_PROD} rollout restart deployment/demo-web &&\n${LAB_ROLLOUT}`,
        labSection: 'config-fault',
        description:
          'ConfigMap 값을 80으로 바로잡고 rollout restart로 새 Pod가 수정된 환경 변수를 다시 읽게 합니다.',
        gitOpsStatus: 'Progressing',
        nodes: [
          ...baseControlNodes('synced', 'syncing'),
          {
            id: 'cfg-web',
            name: 'demo-web-config',
            kind: 'configmap',
            namespace: 'demo-prod',
            position: POS.configmap,
            health: 'syncing',
            metrics: 'PORT="80"',
            summary: '올바른 WHOAMI_PORT_NUMBER="80" 으로 업데이트된 ConfigMap입니다.',
            yaml: makeConfigMapYaml('80'),
          },
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'synced',
            summary: '트래픽 유입 유지',
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: '신규 Pod Readiness 통과를 기다리는 중입니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'syncing',
            replicas: '1/2',
            imageTag: 'v1.10',
            summary: '교정된 ConfigMap을 적용해 2/2 상태로 복구 중입니다.',
            yaml: makeDeploymentYaml(2, 'v1.10', { configRef: 'demo-web-config', maxSurge: 1 }),
          },
          {
            id: 'rs-web',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: POS.replicaset,
            health: 'syncing',
            replicas: '1/2',
            summary: '새 교체 Pod 기동 중입니다.',
            yaml: makeReplicaSetYaml(2, 1),
          },
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', '무중단 서빙 Pod #1'),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-r4t8u', POS.pod2, 'syncing', 'Pending', 'k3d-agent-1', '올바른 ConfigMap("80")으로 기동 중인 신규 Pod', {
            metrics: 'Starting',
          }),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true, label: 'Hotfix 80' },
          { id: 'e-argo-cfg', from: 'argocd-ctrl', to: 'cfg-web', kind: 'gitops', active: true, label: 'Sync Config' },
          { id: 'e-cfg-dep', from: 'cfg-web', to: 'dep-web', kind: 'owns', active: true },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true },
          { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true },
          { id: 'e-dep-rs', from: 'dep-web', to: 'rs-web', kind: 'owns', active: true },
          { id: 'e-rs-pod1', from: 'rs-web', to: 'pod-1', kind: 'owns', active: true },
          { id: 'e-rs-pod2', from: 'rs-web', to: 'pod-2', kind: 'owns', active: true },
        ],
        eventLog: [
          '17:01:02 gitops/prod: commit 71d9c4b (fix WHOAMI_PORT_NUMBER=80)',
          '17:01:04 argocd-controller: ConfigMap demo-web-config synced',
          '17:01:06 kubelet: Deleted CrashLoop Pod, starting demo-web-7f9c8b4d-r4t8u',
        ],
      },
      {
        id: 'cfg-4',
        title: 'ConfigMap 동기화 & 2/2 Healthy 복구 완료',
        command: `${LAB_PROD} get configmap,pods &&\n${LAB_REQUEST}`,
        labSection: 'config-fault',
        description:
          '새 Pod가 80 포트로 정상 바인딩되어 /health 프로브를 통과했습니다. 클러스터가 완전한 Synced & Healthy 상태로 복구되었습니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced'),
          {
            id: 'cfg-web',
            name: 'demo-web-config',
            kind: 'configmap',
            namespace: 'demo-prod',
            position: POS.configmap,
            health: 'synced',
            metrics: 'PORT="80"',
            summary: 'Git과 동기화된 정상 ConfigMap입니다.',
            yaml: makeConfigMapYaml('80'),
          },
          ...steadyDataPlaneNodes(2),
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', '정상 서빙 Pod #1', { metrics: 'Ready' }),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-r4t8u', POS.pod2, 'synced', 'Running', 'k3d-agent-1', '복구된 정상 서빙 Pod #2', { metrics: 'Ready' }),
        ],
        edges: [
          ...STEADY_EDGES,
          { id: 'e-argo-cfg', from: 'argocd-ctrl', to: 'cfg-web', kind: 'gitops', active: false },
          { id: 'e-cfg-dep', from: 'cfg-web', to: 'dep-web', kind: 'owns', active: true },
        ],
        eventLog: [
          '17:01:11 kubelet: demo-web-7f9c8b4d-r4t8u listening on :80 (ReadinessProbe OK)',
          '17:01:12 argocd-controller: Synced & Healthy (2/2 Ready)',
        ],
      },
    ],
  }
const KUSTOMIZE_PREVIEW_SCENARIO: Scenario = {
    id: 'kustomize-preview',
    title: 'Kustomize 멀티 환경 (Prod · Preview)',
    subtitle: '공통 base 매니페스트를 오버레이로 분기해 Prod와 Preview 환경을 동시 운영하는 과정',
    badge: 'Overlays',
    category: 'Overlay',
    difficulty: 'Intermediate',
    steps: [
      {
        id: 'kus-1',
        title: 'Base 매니페스트 + Prod Overlay만 가동 중',
        command: LAB_DEPLOY,
        labSection: 'kubernetes',
        highlightNote: '원본 YAML(base/)은 그대로 두고 환경별 차이(replicas, host)만 overlays/로 덮어쓰는 방식이 Kustomize입니다. 템플릿 변수(values.yaml)를 쓰는 Helm과 달리 순수 YAML 패치만으로 멀티 환경을 관리할 수 있습니다.',
        description:
          '공통 base/ 매니페스트에 overlays/prod 패치(replicas=2, prod.localhost)만 적용되어 demo-prod 네임스페이스가 운영 중입니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced', {
            gitYaml: makeGitManifest('overlays/prod', 'v1.10', 'base + overlays/prod'),
          }),
          {
            id: 'ing-prod',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: [-4.6, 0.7, 0.5],
            health: 'synced',
            metrics: 'prod.localhost',
            summary: 'Prod 전용 도메인(prod.localhost)으로 라우팅합니다.',
            yaml: makeIngressYaml('demo-web-ingress', 'demo-prod', 'prod.localhost'),
          },
          {
            id: 'svc-prod',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: [-1.4, 0.6, 0.5],
            health: 'synced',
            summary: 'demo-prod 네임스페이스 내부 Service입니다.',
            yaml: makeServiceYaml('demo-web-svc', 'demo-prod'),
          },
          {
            id: 'dep-prod',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: [1.25, 0.9, 0.2],
            health: 'synced',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: 'prod 오버레이 패치로 replicas=2가 적용된 Deployment입니다.',
            yaml: makeDeploymentYaml(2, 'v1.10', { namespace: 'demo-prod' }),
          },
          {
            id: 'rs-prod',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.35, 0.7, 0.2],
            health: 'synced',
            replicas: '2/2',
            summary: 'Prod ReplicaSet',
            yaml: makeReplicaSetYaml(2, 2, '7f9c8b4d', 'demo-web', 'demo-prod'),
          },
          makePodNode('pod-p1', 'prod-7f9c-ax92k', [6.5, 0.5, -1.0], 'synced', 'Running', 'k3d-agent-0', 'Prod Pod #1'),
          makePodNode('pod-p2', 'prod-7f9c-m4p1z', [6.5, 0.5, 1.2], 'synced', 'Running', 'k3d-agent-1', 'Prod Pod #2'),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-argo-depp', from: 'argocd-ctrl', to: 'dep-prod', kind: 'gitops', active: false, label: 'overlays/prod' },
          { id: 'e-ingp-svcp', from: 'ing-prod', to: 'svc-prod', kind: 'traffic', active: true },
          { id: 'e-svcp-1', from: 'svc-prod', to: 'pod-p1', kind: 'traffic', active: true },
          { id: 'e-svcp-2', from: 'svc-prod', to: 'pod-p2', kind: 'traffic', active: true },
          { id: 'e-depp-rsp', from: 'dep-prod', to: 'rs-prod', kind: 'owns', active: true },
          { id: 'e-rsp-1', from: 'rs-prod', to: 'pod-p1', kind: 'owns', active: true },
          { id: 'e-rsp-2', from: 'rs-prod', to: 'pod-p2', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:50:00 kustomize: rendered lab/gitops/overlays/prod (namespace=demo-prod, replicas=2)',
        ],
      },
      {
        id: 'kus-2',
        title: 'PR 오픈 → overlays/preview 네임스페이스 병렬 배포',
        command: [
          `${LAB_KUBECTL} create namespace demo-preview --dry-run=client -o yaml | ${LAB_KUBECTL} apply -f -`,
          `${LAB_KUBECTL} apply -k lab/gitops/overlays/preview`,
          `${LAB_KUBECTL} -n demo-preview rollout status deployment/demo-web --timeout=120s`,
          LAB_PREVIEW_REQUEST,
        ].join(' &&\n'),
        labSection: 'preview',
        description:
          '같은 base를 사용하면서 Preview 호스트와 네임스페이스를 따로 설정합니다. 로컬 명령은 오버레이를 배포한 뒤 preview.localhost에서 응답한 Pod를 확인합니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced', {
            gitTag: 'pr-42',
            gitYaml: makeGitManifest('overlays/preview', 'pr-42', 'PR #42 preview overlay'),
          }),
          {
            id: 'ing-prod',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: [-4.6, 0.7, 0.5],
            health: 'synced',
            metrics: 'prod.localhost',
            summary: 'Prod 인그레스 (영향 없음)',
            yaml: makeIngressYaml('demo-web-ingress', 'demo-prod', 'prod.localhost'),
          },
          {
            id: 'svc-prod',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: [-1.4, 0.6, 0.5],
            health: 'synced',
            summary: 'Prod Service',
            yaml: makeServiceYaml('demo-web-svc', 'demo-prod'),
          },
          {
            id: 'dep-prod',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: [1.25, 0.9, 0.2],
            health: 'synced',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: 'Prod Deployment (v1.10)',
            yaml: makeDeploymentYaml(2, 'v1.10', { namespace: 'demo-prod' }),
          },
          {
            id: 'rs-prod',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.35, 0.7, 0.2],
            health: 'synced',
            replicas: '2/2',
            summary: 'Prod ReplicaSet',
            yaml: makeReplicaSetYaml(2, 2, '7f9c8b4d', 'demo-web', 'demo-prod'),
          },
          makePodNode('pod-p1', 'prod-7f9c-ax92k', [6.5, 0.5, -1.0], 'synced', 'Running', 'k3d-agent-0', 'Prod Pod #1'),
          makePodNode('pod-p2', 'prod-7f9c-m4p1z', [6.5, 0.5, 1.2], 'synced', 'Running', 'k3d-agent-1', 'Prod Pod #2'),
          {
            id: 'ing-prev',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-preview',
            position: [-4.6, 0.7, 4.4],
            health: 'synced',
            metrics: 'preview.localhost',
            summary: 'PR #42 프리뷰 도메인(preview.localhost) 패치가 적용된 Ingress입니다.',
            yaml: makeIngressYaml('demo-web-ingress', 'demo-preview', 'preview.localhost'),
          },
          {
            id: 'svc-prev',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-preview',
            position: [-1.4, 0.6, 4.4],
            health: 'synced',
            summary: 'demo-preview 네임스페이스의 Pod를 선택하는 Service입니다.',
            yaml: makeServiceYaml('demo-web-svc', 'demo-preview'),
          },
          {
            id: 'dep-prev',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-preview',
            position: [1.25, 0.9, 4.4],
            health: 'synced',
            replicas: '1/1',
            imageTag: 'pr-42',
            summary: '공통 base의 replicas=1을 사용하는 Preview Deployment입니다.',
            yaml: makeDeploymentYaml(1, 'pr-42', { namespace: 'demo-preview' }),
          },
          {
            id: 'rs-prev',
            name: 'demo-web-5c1a9f0e',
            kind: 'replicaset',
            namespace: 'demo-preview',
            position: [4.35, 0.7, 4.4],
            health: 'synced',
            replicas: '1/1',
            summary: 'Preview ReplicaSet',
            yaml: makeReplicaSetYaml(1, 1, '5c1a9f0e', 'demo-web', 'demo-preview'),
          },
          makePodNode('pod-pr1', 'preview-5c1a-w3q8t', [6.5, 0.5, 4.4], 'synced', 'Running', 'k3d-agent-1', 'PR #42 테스트용 임시 Preview Pod입니다.', {
            tag: 'pr-42',
            namespace: 'demo-preview',
            metrics: 'PR #42',
          }),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-argo-depp', from: 'argocd-ctrl', to: 'dep-prod', kind: 'gitops', active: false },
          { id: 'e-argo-deppr', from: 'argocd-ctrl', to: 'dep-prev', kind: 'gitops', active: true, label: 'overlays/preview' },
          { id: 'e-ingp-svcp', from: 'ing-prod', to: 'svc-prod', kind: 'traffic', active: true },
          { id: 'e-svcp-1', from: 'svc-prod', to: 'pod-p1', kind: 'traffic', active: true },
          { id: 'e-svcp-2', from: 'svc-prod', to: 'pod-p2', kind: 'traffic', active: true },
          { id: 'e-depp-rsp', from: 'dep-prod', to: 'rs-prod', kind: 'owns', active: true },
          { id: 'e-rsp-1', from: 'rs-prod', to: 'pod-p1', kind: 'owns', active: true },
          { id: 'e-rsp-2', from: 'rs-prod', to: 'pod-p2', kind: 'owns', active: true },
          { id: 'e-ingpr-svcpr', from: 'ing-prev', to: 'svc-prev', kind: 'traffic', active: true, label: 'preview.localhost' },
          { id: 'e-svcpr-1', from: 'svc-prev', to: 'pod-pr1', kind: 'traffic', active: true },
          { id: 'e-deppr-rspr', from: 'dep-prev', to: 'rs-prev', kind: 'owns', active: true },
          { id: 'e-rspr-1', from: 'rs-prev', to: 'pod-pr1', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:50:12 argocd-applicationset: PR #42 opened -> created demo-preview app',
          '16:50:18 ingress: preview.localhost -> demo-preview/demo-web-svc (200 OK)',
        ],
      },
      {
        id: 'kus-3',
        title: 'Preview 환경 정리 (오버레이 및 네임스페이스 삭제)',
        command: `${LAB_KUBECTL} delete -k lab/gitops/overlays/preview --ignore-not-found &&\n${LAB_KUBECTL} delete namespace demo-preview --ignore-not-found`,
        labSection: 'preview',
        description:
          '검증이 끝난 Preview 오버레이와 demo-preview 네임스페이스를 삭제합니다. Prod 네임스페이스(demo-prod)는 전혀 영향을 받지 않습니다.',
        gitOpsStatus: 'Progressing',
        nodes: [
          ...baseControlNodes('synced', 'syncing'),
          {
            id: 'ing-prod',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: [-4.6, 0.7, 0.5],
            health: 'synced',
            metrics: 'prod.localhost',
            summary: 'Prod 인그레스 정상 유지',
            yaml: makeIngressYaml('demo-web-ingress', 'demo-prod', 'prod.localhost'),
          },
          {
            id: 'svc-prod',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: [-1.4, 0.6, 0.5],
            health: 'synced',
            summary: 'Prod Service 정상 유지',
            yaml: makeServiceYaml('demo-web-svc', 'demo-prod'),
          },
          {
            id: 'dep-prod',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: [1.25, 0.9, 0.2],
            health: 'synced',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: 'Prod Deployment 무중단 유지',
            yaml: makeDeploymentYaml(2, 'v1.10', { namespace: 'demo-prod' }),
          },
          {
            id: 'rs-prod',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.35, 0.7, 0.2],
            health: 'synced',
            replicas: '2/2',
            summary: 'Prod ReplicaSet',
            yaml: makeReplicaSetYaml(2, 2, '7f9c8b4d', 'demo-web', 'demo-prod'),
          },
          makePodNode('pod-p1', 'prod-7f9c-ax92k', [6.5, 0.5, -1.0], 'synced', 'Running', 'k3d-agent-0', 'Prod Pod #1'),
          makePodNode('pod-p2', 'prod-7f9c-m4p1z', [6.5, 0.5, 1.2], 'synced', 'Running', 'k3d-agent-1', 'Prod Pod #2'),
          {
            id: 'dep-prev',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-preview',
            position: [1.25, 0.9, 4.4],
            health: 'terminating',
            replicas: '0/0',
            imageTag: 'pr-42',
            summary: 'PR 머지 후 정리 중인 Preview Deployment입니다.',
            yaml: makeDeploymentYaml(0, 'pr-42', { namespace: 'demo-preview' }),
          },
          makePodNode('pod-pr1', 'preview-5c1a-w3q8t', [6.5, 0.5, 4.4], 'terminating', 'Terminating', 'k3d-agent-1', '종료 중인 임시 Preview Pod입니다.', {
            tag: 'pr-42',
            namespace: 'demo-preview',
            metrics: 'Pruning',
          }),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-ingp-svcp', from: 'ing-prod', to: 'svc-prod', kind: 'traffic', active: true },
          { id: 'e-svcp-1', from: 'svc-prod', to: 'pod-p1', kind: 'traffic', active: true },
          { id: 'e-svcp-2', from: 'svc-prod', to: 'pod-p2', kind: 'traffic', active: true },
          { id: 'e-depp-rsp', from: 'dep-prod', to: 'rs-prod', kind: 'owns', active: true },
          { id: 'e-rsp-1', from: 'rs-prod', to: 'pod-p1', kind: 'owns', active: true },
          { id: 'e-rsp-2', from: 'rs-prod', to: 'pod-p2', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:52:00 git: PR #42 merged & branch deleted',
          '16:52:03 kubectl: deleted ephemeral namespace demo-preview',
        ],
      },
    ],
  }
const HPA_AUTOSCALE_SCENARIO: Scenario = {
    id: 'hpa-autoscale',
    title: 'HPA 트래픽 급증 오토스케일링',
    subtitle: 'CPU 사용률에 따라 Deployment replicas를 자동 확장·축소하는 과정',
    badge: 'HPA Scale',
    category: 'Scaling',
    difficulty: 'Intermediate',
    steps: [
      {
        id: 'hpa-1',
        title: 'HPA 적용 및 평시 트래픽 확인 (Min 2 Replicas)',
        command: `${LAB_KUBECTL} apply -f lab/gitops/experiments/hpa.yaml &&\n${LAB_PROD} get hpa demo-web-hpa`,
        labSection: 'hpa',
        highlightNote: `Argo CD Application(demo-prod)을 연결한 상태라면 selfHeal이 replicas를 되돌리므로 먼저 ${LAB_DELETE_ARGO_APP} 로 해제하거나 Application에 ignoreDifferences를 추가하세요.`,
        description:
          'Metrics Server가 제공하는 Pod CPU 사용률(24%)을 HPA가 읽습니다. 목표 임계치(60%)보다 여유 있으므로 최소 레플리카 2개를 유지합니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced', HPA_APP),
          {
            id: 'hpa-web',
            name: 'demo-web-hpa',
            kind: 'hpa',
            namespace: 'demo-prod',
            position: POS.hpa,
            health: 'synced',
            replicas: '2 -> 2',
            metrics: 'CPU 24% / 60%',
            summary: '목표 CPU 60% 기준으로 2~6개 범위에서 레플리카를 자동 조절하는 HPA입니다.',
            yaml: makeHpaYaml(24, 2, 2),
          },
          ...steadyDataPlaneNodes(2),
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', 'CPU 25%로 여유 있게 동작 중입니다.', { metrics: 'CPU 25%' }),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-m4p1z', POS.pod2, 'synced', 'Running', 'k3d-agent-1', 'CPU 23%로 여유 있게 동작 중입니다.', { metrics: 'CPU 23%' }),
        ],
        edges: [
          ...STEADY_EDGES,
          { id: 'e-hpa-dep', from: 'hpa-web', to: 'dep-web', kind: 'reference', active: false, label: 'Target 60%' },
        ],
        eventLog: [
          '16:40:00 hpa-controller: CPU utilization 24% <= target 60% (replicas=2)',
        ],
      },
      {
        id: 'hpa-2',
        title: '부하 급증 주입 (클러스터 내부 부하 Pod 실행)',
        command: `${LAB_PROD} run load-gen --rm -i --restart=Never --image=busybox:1.37 -- /bin/sh -c 'end=$(($(date +%s)+35)); while [ $(date +%s) -lt $end ]; do wget -q -O- http://demo-web-svc >/dev/null; done'`,
        labSection: 'hpa',
        highlightNote: '별도 도구 설치 없이 클러스터 안에 임시 busybox Pod를 띄워 35초간 연속 요청을 보냅니다.',
        description:
          '동시 요청이 급증하며 Pod CPU가 목표치를 초과합니다. HPA가 기본 계산식에 따라 Deployment 스케일아웃을 지시합니다.',
        gitOpsStatus: 'Progressing',
        nodes: [
          ...baseControlNodes('synced', 'synced', HPA_APP),
          {
            id: 'hpa-web',
            name: 'demo-web-hpa',
            kind: 'hpa',
            namespace: 'demo-prod',
            position: POS.hpa,
            health: 'syncing',
            replicas: '2 -> 4',
            metrics: 'CPU 96% / 60%',
            summary: '평균 CPU 사용률 96%를 감지하고 목표 레플리카를 4로 상향 계산했습니다.',
            yaml: makeHpaYaml(96, 2, 4),
          },
          {
            id: 'ing-web',
            name: 'demo-web-ingress',
            kind: 'ingress',
            namespace: 'demo-prod',
            position: POS.ingress,
            health: 'synced',
            metrics: '800 req/s',
            summary: '유입 트래픽이 급증해 Service로 전달 중입니다.',
            yaml: makeIngressYaml(),
          },
          {
            id: 'svc-web',
            name: 'demo-web-svc',
            kind: 'service',
            namespace: 'demo-prod',
            position: POS.service,
            health: 'synced',
            summary: '기존 Pod 2개에 부하가 집중되어 신규 Pod 합류를 대기 중입니다.',
            yaml: makeServiceYaml(),
          },
          {
            id: 'dep-web',
            name: 'demo-web',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: POS.deployment,
            health: 'syncing',
            replicas: '2/4',
            imageTag: 'v1.10',
            summary: 'HPA의 scale 하위 리소스 요청을 받아 레플리카를 4로 확장 중입니다.',
            yaml: makeDeploymentYaml(4),
          },
          {
            id: 'rs-web',
            name: 'demo-web-7f9c8b4d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: POS.replicaset,
            health: 'syncing',
            replicas: '2/4',
            summary: '추가 Pod 2개를 스케줄링하고 있습니다.',
            yaml: makeReplicaSetYaml(4, 2),
          },
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', '높은 CPU 부하 처리 중 (88%)', { metrics: 'CPU 98%' }),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-m4p1z', POS.pod2, 'synced', 'Running', 'k3d-agent-1', '높은 CPU 부하 처리 중 (84%)', { metrics: 'CPU 94%' }),
          makePodNode('pod-3', 'demo-web-7f9c8b4d-h9x4d', POS.pod3, 'syncing', 'Pending', 'k3d-agent-0', '오토스케일로 새로 생성 중인 Pod #3', { metrics: 'Pending' }),
          makePodNode('pod-4', 'demo-web-7f9c8b4d-k6m8n', POS.pod4, 'syncing', 'Pending', 'k3d-agent-1', '오토스케일로 새로 생성 중인 Pod #4', { metrics: 'Pending' }),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-hpa-dep', from: 'hpa-web', to: 'dep-web', kind: 'reference', active: true, label: 'Scale -> 4' },
          { id: 'e-ing-svc', from: 'ing-web', to: 'svc-web', kind: 'traffic', active: true, label: 'Spike 800 rps' },
          { id: 'e-svc-pod1', from: 'svc-web', to: 'pod-1', kind: 'traffic', active: true },
          { id: 'e-svc-pod2', from: 'svc-web', to: 'pod-2', kind: 'traffic', active: true },
          { id: 'e-dep-rs', from: 'dep-web', to: 'rs-web', kind: 'owns', active: true },
          { id: 'e-rs-pod1', from: 'rs-web', to: 'pod-1', kind: 'owns', active: true },
          { id: 'e-rs-pod2', from: 'rs-web', to: 'pod-2', kind: 'owns', active: true },
          { id: 'e-rs-pod3', from: 'rs-web', to: 'pod-3', kind: 'owns', active: true },
          { id: 'e-rs-pod4', from: 'rs-web', to: 'pod-4', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:40:25 metrics-server: demo-web avg CPU jumped to 96% (target 60%)',
          '16:40:26 hpa-controller: New size: 4; reason: cpu resource utilization above target',
          '16:40:27 deployment/demo-web: Scaled up replica set demo-web-7f9c8b4d to 4',
        ],
      },
      {
        id: 'hpa-3',
        title: 'CPU 사용량 · 확장된 Pod 상태 확인',
        command: `${LAB_PROD} top pods &&\n${LAB_PROD} get hpa,pods`,
        labSection: 'hpa',
        description:
          '신규 Pod가 Ready 상태가 되어 여러 Pod가 트래픽을 나눠 받습니다. 평균 CPU 사용률이 목표 60% 부근으로 내려가면 복제본 수를 유지합니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced', HPA_APP),
          {
            id: 'hpa-web',
            name: 'demo-web-hpa',
            kind: 'hpa',
            namespace: 'demo-prod',
            position: POS.hpa,
            health: 'synced',
            replicas: '4/4',
            metrics: 'CPU 56% / 60%',
            summary: '확장된 4개 Pod 덕분에 CPU가 목표치 아래로 안정화되었습니다.',
            yaml: makeHpaYaml(56, 4, 4),
          },
          ...steadyDataPlaneNodes(4),
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', '안정화 분산 서빙 Pod #1', { metrics: 'CPU 57%' }),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-m4p1z', POS.pod2, 'synced', 'Running', 'k3d-agent-1', '안정화 분산 서빙 Pod #2', { metrics: 'CPU 55%' }),
          makePodNode('pod-3', 'demo-web-7f9c8b4d-h9x4d', POS.pod3, 'synced', 'Running', 'k3d-agent-0', '오토스케일로 합류한 Pod #3', { metrics: 'CPU 56%' }),
          makePodNode('pod-4', 'demo-web-7f9c8b4d-k6m8n', POS.pod4, 'synced', 'Running', 'k3d-agent-1', '오토스케일로 합류한 Pod #4', { metrics: 'CPU 56%' }),
        ],
        edges: [
          ...STEADY_EDGES,
          { id: 'e-hpa-dep', from: 'hpa-web', to: 'dep-web', kind: 'reference', active: true, label: 'Balanced 56%' },
          { id: 'e-svc-pod3', from: 'svc-web', to: 'pod-3', kind: 'traffic', active: true },
          { id: 'e-svc-pod4', from: 'svc-web', to: 'pod-4', kind: 'traffic', active: true },
          { id: 'e-rs-pod3', from: 'rs-web', to: 'pod-3', kind: 'owns', active: true },
          { id: 'e-rs-pod4', from: 'rs-web', to: 'pod-4', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:40:34 endpoints/demo-web-svc: 4 ready addresses',
          '16:40:42 hpa-controller: CPU stabilized at 56% across 4 replicas',
        ],
      },
      {
        id: 'hpa-4',
        title: '트래픽 감소 & 쿨다운(60s) 후 2개로 Scale-In',
        command: `${LAB_PROD} get hpa demo-web-hpa -w`,
        labSection: 'hpa',
        highlightNote: '부하가 끝나고 60초가 지나면 REPLICAS가 다시 2로 줄어듭니다. 실습 후 HPA는 kubectl delete -f lab/gitops/experiments/hpa.yaml 로 정리할 수 있습니다.',
        description:
          '부하 테스트 종료 후 안정화 윈도우(stabilizationWindowSeconds)가 지나 HPA가 목표 복제본을 2로 낮춥니다. ReplicaSet이 실제 Pod 수를 맞춥니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced', HPA_APP),
          {
            id: 'hpa-web',
            name: 'demo-web-hpa',
            kind: 'hpa',
            namespace: 'demo-prod',
            position: POS.hpa,
            health: 'synced',
            replicas: '2/2',
            metrics: 'CPU 21% / 60%',
            summary: '안정화 윈도우 종료 후 최소 레플리카 2개로 비용 최적화 완료.',
            yaml: makeHpaYaml(21, 2, 2),
          },
          ...steadyDataPlaneNodes(2),
          makePodNode('pod-1', 'demo-web-7f9c8b4d-ax92k', POS.pod1, 'synced', 'Running', 'k3d-agent-0', '유지 중인 정상 Pod #1', { metrics: 'CPU 21%' }),
          makePodNode('pod-2', 'demo-web-7f9c8b4d-m4p1z', POS.pod2, 'synced', 'Running', 'k3d-agent-1', '유지 중인 정상 Pod #2', { metrics: 'CPU 21%' }),
        ],
        edges: [
          ...STEADY_EDGES,
          { id: 'e-hpa-dep', from: 'hpa-web', to: 'dep-web', kind: 'reference', active: false, label: 'Scale-In -> 2' },
        ],
        eventLog: [
          '16:45:40 hpa-controller: Stabilization window passed, scaling down 4 -> 2',
          '16:45:44 deployment/demo-web: Scaled down to 2 replicas',
        ],
      },
    ],
  }

const CANARY_RELEASE_SCENARIO: Scenario = {
    id: 'canary-release',
    title: 'Canary 점진 배포 (90/10 → 100%)',
    subtitle: '가중치 트래픽 분할(HTTPRoute 개념 · k3d TraefikService 실습)로 새 버전을 점진 검증하는 과정',
    badge: 'Canary',
    category: 'Release',
    difficulty: 'Advanced',
    steps: [
      {
        id: 'can-1',
        title: 'Stable v1.10 + Canary v1.11.0 90/10 가중치 구성 배포',
        command: `${LAB_KUBECTL} create namespace demo-prod --dry-run=client -o yaml | ${LAB_KUBECTL} apply -f - &&\n${LAB_KUBECTL} apply -f lab/gitops/experiments/canary/canary-10.yaml &&\n${LAB_PROD} rollout status deployment/demo-web-canary --timeout=120s`,
        labSection: 'canary',
        highlightNote: '시각화는 표준 Gateway API(HTTPRoute) 모델을 보여주고, 로컬 k3d 명령은 추가 설치 없이 바로 실행되는 내장 Traefik CRD(TraefikService + IngressRoute)로 동일한 90/10 가중치 분할을 실행합니다.',
        description:
          '기존 Stable v1.10이 90% 트래픽을 처리하는 상태에서 v1.11.0 Canary 워크로드와 10% 가중치 라우팅을 배포합니다.',
        gitOpsStatus: 'Progressing',
        nodes: [
          ...baseControlNodes('synced', 'syncing', {
            gitTag: 'v1.11.0',
            gitYaml: makeGitManifest('overlays/canary', 'v1.11.0', 'add canary weight 10%'),
          }),
          {
            id: 'ing-web',
            name: 'demo-web-canary',
            kind: 'ingress',
            apiKind: 'HTTPRoute',
            namespace: 'demo-prod',
            position: [-4.8, 0.7, 1.8],
            health: 'syncing',
            metrics: '100% → 90/10',
            summary: '가중치 기반 트래픽 분할(90% Stable / 10% Canary)을 준비 중입니다.',
            yaml: makeCanaryRouteYaml(0),
          },
          {
            id: 'svc-stable',
            name: 'demo-web-stable',
            kind: 'service',
            namespace: 'demo-prod',
            position: [-1.6, 0.6, 0.6],
            health: 'synced',
            metrics: '100% Weight',
            summary: '안정 버전 v1.10 Pod로 연결되는 Stable Service입니다.',
            yaml: makeServiceYaml('demo-web-stable', 'demo-prod', 'demo-web-stable'),
          },
          {
            id: 'dep-stable',
            name: 'demo-web-stable',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: [0.95, 0.9, -0.9],
            health: 'synced',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: '프로덕션 주력 v1.10 Deployment입니다.',
            yaml: makeDeploymentYaml(2, 'v1.10', { name: 'demo-web-stable', appLabel: 'demo-web-stable' }),
          },
          {
            id: 'rs-stable',
            name: 'demo-web-stable-7f9c',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.25, 0.7, -0.2],
            health: 'synced',
            replicas: '2/2',
            summary: 'Stable Pod 2개를 유지합니다.',
            yaml: makeReplicaSetYaml(2, 2, '7f9c', 'demo-web-stable'),
          },
          makePodNode('pod-s1', 'stable-7f9c-ax92k', [6.6, 0.5, -1.6], 'synced', 'Running', 'k3d-agent-0', 'Stable Pod #1 (v1.10)', { appLabel: 'demo-web-stable' }),
          makePodNode('pod-s2', 'stable-7f9c-m4p1z', [6.6, 0.5, 0.6], 'synced', 'Running', 'k3d-agent-1', 'Stable Pod #2 (v1.10)', { appLabel: 'demo-web-stable' }),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true, label: 'Canary 10%' },
          { id: 'e-argo-ing', from: 'argocd-ctrl', to: 'ing-web', kind: 'gitops', active: true },
          { id: 'e-ing-svcs', from: 'ing-web', to: 'svc-stable', kind: 'traffic', active: true, label: '100%' },
          { id: 'e-svcs-p1', from: 'svc-stable', to: 'pod-s1', kind: 'traffic', active: true },
          { id: 'e-svcs-p2', from: 'svc-stable', to: 'pod-s2', kind: 'traffic', active: true },
          { id: 'e-deps-rss', from: 'dep-stable', to: 'rs-stable', kind: 'owns', active: true },
          { id: 'e-rss-p1', from: 'rs-stable', to: 'pod-s1', kind: 'owns', active: true },
          { id: 'e-rss-p2', from: 'rs-stable', to: 'pod-s2', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:30:01 gitops/prod: commit 3b7f21a (canary track v1.11.0, weight=10)',
          '16:30:03 argocd-controller: Creating demo-web-canary resources',
        ],
      },
      {
        id: 'can-2',
        title: '90% Stable / 10% Canary 실트래픽 분배 확인',
        command: LAB_CANARY_REQUEST,
        labSection: 'canary',
        highlightNote: '10번 요청을 보내면 대략 9번은 Name: stable-v1.10, 1번은 Name: canary-v1.11이 응답합니다.',
        description:
          '별도의 Canary Deployment와 Service가 생성되어 요청의 약 10%가 v1.11.0으로 라우팅됩니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced', { gitTag: 'v1.11.0' }),
          {
            id: 'ing-web',
            name: 'demo-web-canary',
            kind: 'ingress',
            apiKind: 'HTTPRoute',
            namespace: 'demo-prod',
            position: [-4.8, 0.7, 1.8],
            health: 'synced',
            metrics: '90% / 10%',
            summary: '가중치 규칙에 따라 90%는 Stable로, 10%는 Canary로 분배합니다.',
            yaml: makeCanaryRouteYaml(10),
          },
          {
            id: 'svc-stable',
            name: 'demo-web-stable',
            kind: 'service',
            namespace: 'demo-prod',
            position: [-1.6, 0.6, 0.4],
            health: 'synced',
            metrics: '90% Weight',
            summary: '전체 요청의 90%를 처리하는 Stable Service입니다.',
            yaml: makeServiceYaml('demo-web-stable', 'demo-prod', 'demo-web-stable'),
          },
          {
            id: 'svc-canary',
            name: 'demo-web-canary',
            kind: 'service',
            namespace: 'demo-prod',
            position: [-1.6, 0.6, 3.2],
            health: 'synced',
            metrics: '10% Weight',
            summary: '신규 v1.11.0 검증용 10% 트래픽만 수신합니다.',
            yaml: makeServiceYaml('demo-web-canary', 'demo-prod', 'demo-web-canary'),
          },
          {
            id: 'dep-stable',
            name: 'demo-web-stable',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: [0.95, 0.9, -0.9],
            health: 'synced',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: 'Stable Deployment (v1.10)',
            yaml: makeDeploymentYaml(2, 'v1.10', { name: 'demo-web-stable', appLabel: 'demo-web-stable' }),
          },
          {
            id: 'rs-stable',
            name: 'demo-web-stable-7f9c',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.25, 0.7, -0.2],
            health: 'synced',
            replicas: '2/2',
            summary: 'Stable ReplicaSet',
            yaml: makeReplicaSetYaml(2, 2, '7f9c', 'demo-web-stable'),
          },
          {
            id: 'dep-canary',
            name: 'demo-web-canary',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: [0.95, 0.9, 2.7],
            health: 'synced',
            replicas: '1/1',
            imageTag: 'v1.11.0',
            summary: 'Canary 검증용 1개 레플리카 Deployment입니다.',
            yaml: makeDeploymentYaml(1, 'v1.11.0', { name: 'demo-web-canary', appLabel: 'demo-web-canary' }),
          },
          {
            id: 'rs-canary',
            name: 'demo-web-canary-4e8d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.25, 0.7, 3.8],
            health: 'synced',
            replicas: '1/1',
            summary: 'Canary Pod 1개를 관리합니다.',
            yaml: makeReplicaSetYaml(1, 1, '4e8d', 'demo-web-canary'),
          },
          makePodNode('pod-s1', 'stable-7f9c-ax92k', [6.7, 0.5, -1.8], 'synced', 'Running', 'k3d-agent-0', 'Stable Pod #1 (v1.10)', { appLabel: 'demo-web-stable' }),
          makePodNode('pod-s2', 'stable-7f9c-m4p1z', [6.7, 0.5, 0.4], 'synced', 'Running', 'k3d-agent-1', 'Stable Pod #2 (v1.10)', { appLabel: 'demo-web-stable' }),
          makePodNode('pod-c1', 'canary-4e8d-p9w2x', [6.7, 0.5, 2.5], 'synced', 'Running', 'k3d-agent-0', '10% 실트래픽을 검증 중인 Canary Pod입니다.', {
            tag: 'v1.11.0', appLabel: 'demo-web-canary',
            metrics: 'P99 18ms · 0% Err',
          }),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-argo-depc', from: 'argocd-ctrl', to: 'dep-canary', kind: 'gitops', active: true, label: 'Canary Synced' },
          { id: 'e-ing-svcs', from: 'ing-web', to: 'svc-stable', kind: 'traffic', active: true, label: '90%' },
          { id: 'e-ing-svcc', from: 'ing-web', to: 'svc-canary', kind: 'traffic', active: true, label: '10%' },
          { id: 'e-svcs-p1', from: 'svc-stable', to: 'pod-s1', kind: 'traffic', active: true },
          { id: 'e-svcs-p2', from: 'svc-stable', to: 'pod-s2', kind: 'traffic', active: true },
          { id: 'e-svcc-c1', from: 'svc-canary', to: 'pod-c1', kind: 'traffic', active: true },
          { id: 'e-deps-rss', from: 'dep-stable', to: 'rs-stable', kind: 'owns', active: true },
          { id: 'e-rss-p1', from: 'rs-stable', to: 'pod-s1', kind: 'owns', active: true },
          { id: 'e-rss-p2', from: 'rs-stable', to: 'pod-s2', kind: 'owns', active: true },
          { id: 'e-depc-rsc', from: 'dep-canary', to: 'rs-canary', kind: 'owns', active: true },
          { id: 'e-rsc-c1', from: 'rs-canary', to: 'pod-c1', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:30:10 metrics: canary error_rate=0.00%, p99_latency=18ms (SLO pass)',
          '16:30:12 ingress: routing 90% -> demo-web-stable, 10% -> demo-web-canary',
        ],
      },
      {
        id: 'can-3',
        title: 'SLO 통과 → 50% / 50% 트래픽 승격',
        command: `${LAB_KUBECTL} apply -f lab/gitops/experiments/canary/canary-50.yaml &&\n${LAB_PROD} rollout status deployment/demo-web-canary --timeout=120s &&\n${LAB_CANARY_REQUEST}`,
        labSection: 'canary',
        description:
          '10% 카나리 지표가 안정적이므로 Canary Pod를 2개로 증설하고 트래픽 비중을 50:50으로 확대합니다.',
        gitOpsStatus: 'Progressing',
        nodes: [
          ...baseControlNodes('synced', 'syncing', { gitTag: 'v1.11.0' }),
          {
            id: 'ing-web',
            name: 'demo-web-canary',
            kind: 'ingress',
            apiKind: 'HTTPRoute',
            namespace: 'demo-prod',
            position: [-4.8, 0.7, 1.8],
            health: 'syncing',
            metrics: '50% / 50%',
            summary: 'HTTPRoute 가중치가 50% / 50%로 승격되었습니다.',
            yaml: makeCanaryRouteYaml(50),
          },
          {
            id: 'svc-stable',
            name: 'demo-web-stable',
            kind: 'service',
            namespace: 'demo-prod',
            position: [-1.6, 0.6, 0.4],
            health: 'synced',
            metrics: '50% Weight',
            summary: 'Stable Service (50%)',
            yaml: makeServiceYaml('demo-web-stable', 'demo-prod', 'demo-web-stable'),
          },
          {
            id: 'svc-canary',
            name: 'demo-web-canary',
            kind: 'service',
            namespace: 'demo-prod',
            position: [-1.6, 0.6, 3.2],
            health: 'syncing',
            metrics: '50% Weight',
            summary: 'Canary Service (50%)',
            yaml: makeServiceYaml('demo-web-canary', 'demo-prod', 'demo-web-canary'),
          },
          {
            id: 'dep-stable',
            name: 'demo-web-stable',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: [0.95, 0.9, -0.9],
            health: 'synced',
            replicas: '2/2',
            imageTag: 'v1.10',
            summary: 'Stable Deployment',
            yaml: makeDeploymentYaml(2, 'v1.10', { name: 'demo-web-stable', appLabel: 'demo-web-stable' }),
          },
          {
            id: 'rs-stable',
            name: 'demo-web-stable-7f9c',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.25, 0.7, -0.2],
            health: 'synced',
            replicas: '2/2',
            summary: 'Stable ReplicaSet',
            yaml: makeReplicaSetYaml(2, 2, '7f9c', 'demo-web-stable'),
          },
          {
            id: 'dep-canary',
            name: 'demo-web-canary',
            kind: 'deployment',
            namespace: 'demo-prod',
            position: [0.95, 0.9, 2.7],
            health: 'syncing',
            replicas: '2/2',
            imageTag: 'v1.11.0',
            summary: '50% 트래픽 부하를 감당하기 위해 Canary 레플리카를 2개로 증설했습니다.',
            yaml: makeDeploymentYaml(2, 'v1.11.0', { name: 'demo-web-canary', appLabel: 'demo-web-canary' }),
          },
          {
            id: 'rs-canary',
            name: 'demo-web-canary-4e8d',
            kind: 'replicaset',
            namespace: 'demo-prod',
            position: [4.25, 0.7, 3.8],
            health: 'syncing',
            replicas: '2/2',
            summary: 'Canary Pod 2/2 Ready',
            yaml: makeReplicaSetYaml(2, 2, '4e8d', 'demo-web-canary'),
          },
          makePodNode('pod-s1', 'stable-7f9c-ax92k', [6.7, 0.5, -1.8], 'synced', 'Running', 'k3d-agent-0', 'Stable Pod #1', { appLabel: 'demo-web-stable' }),
          makePodNode('pod-s2', 'stable-7f9c-m4p1z', [6.7, 0.5, 0.2], 'synced', 'Running', 'k3d-agent-1', 'Stable Pod #2', { appLabel: 'demo-web-stable' }),
          makePodNode('pod-c1', 'canary-4e8d-p9w2x', [6.7, 0.5, 2.3], 'synced', 'Running', 'k3d-agent-0', 'Canary Pod #1', { tag: 'v1.11.0', appLabel: 'demo-web-canary', metrics: '25% Traffic' }),
          makePodNode('pod-c2', 'canary-4e8d-n8c5q', [6.7, 0.5, 4.4], 'synced', 'Running', 'k3d-agent-1', '증설된 Canary Pod #2', { tag: 'v1.11.0', appLabel: 'demo-web-canary', metrics: '25% Traffic' }),
        ],
        edges: [
          { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
          { id: 'e-argo-depc', from: 'argocd-ctrl', to: 'dep-canary', kind: 'gitops', active: true, label: 'Scale 2' },
          { id: 'e-ing-svcs', from: 'ing-web', to: 'svc-stable', kind: 'traffic', active: true, label: '50%' },
          { id: 'e-ing-svcc', from: 'ing-web', to: 'svc-canary', kind: 'traffic', active: true, label: '50%' },
          { id: 'e-svcs-p1', from: 'svc-stable', to: 'pod-s1', kind: 'traffic', active: true },
          { id: 'e-svcs-p2', from: 'svc-stable', to: 'pod-s2', kind: 'traffic', active: true },
          { id: 'e-svcc-c1', from: 'svc-canary', to: 'pod-c1', kind: 'traffic', active: true },
          { id: 'e-svcc-c2', from: 'svc-canary', to: 'pod-c2', kind: 'traffic', active: true },
          { id: 'e-deps-rss', from: 'dep-stable', to: 'rs-stable', kind: 'owns', active: true },
          { id: 'e-rss-p1', from: 'rs-stable', to: 'pod-s1', kind: 'owns', active: true },
          { id: 'e-rss-p2', from: 'rs-stable', to: 'pod-s2', kind: 'owns', active: true },
          { id: 'e-depc-rsc', from: 'dep-canary', to: 'rs-canary', kind: 'owns', active: true },
          { id: 'e-rsc-c1', from: 'rs-canary', to: 'pod-c1', kind: 'owns', active: true },
          { id: 'e-rsc-c2', from: 'rs-canary', to: 'pod-c2', kind: 'owns', active: true },
        ],
        eventLog: [
          '16:31:05 argocd-controller: Updated HTTPRoute weights 50/50 and canary replicas=2',
          '16:31:08 metrics: canary 50% traffic healthy (0% 5xx, P99=19ms)',
        ],
      },
      {
        id: 'can-4',
        title: 'v1.11.0 정식 승격 & Canary 리소스 정리',
        command: `${LAB_KUBECTL} apply -f lab/gitops/experiments/canary/canary-100.yaml &&\n${LAB_PROD} rollout status deployment/demo-web-stable --timeout=120s &&\n${LAB_PROD} delete deploy/demo-web-canary svc/demo-web-canary --ignore-not-found &&\n${LAB_CANARY_REQUEST}`,
        labSection: 'canary',
        description:
          'Stable Deployment를 v1.11.0으로 교체하고 100% 트래픽을 보낸 뒤 임시 Canary 리소스를 정리합니다.',
        gitOpsStatus: 'Synced',
        nodes: [
          ...baseControlNodes('synced', 'synced', {
            gitTag: 'v1.11.0',
            gitYaml: makeGitManifest('overlays/prod', 'v1.11.0', 'canary promoted to 100% v1.11.0'),
          }),
          ...steadyDataPlaneNodes(2, 'v1.11.0', true),
          makePodNode('pod-1', 'demo-web-stable-8b4d2a1c-h5k2p', POS.pod1, 'synced', 'Running', 'k3d-agent-0', 'v1.11.0 정식 트래픽 서빙 Pod #1', { tag: 'v1.11.0', appLabel: 'demo-web-stable' }),
          makePodNode('pod-2', 'demo-web-stable-8b4d2a1c-v9r4m', POS.pod2, 'synced', 'Running', 'k3d-agent-1', 'v1.11.0 정식 트래픽 서빙 Pod #2', { tag: 'v1.11.0', appLabel: 'demo-web-stable' }),
        ],
        edges: STEADY_EDGES,
        eventLog: [
          '16:32:10 argocd-controller: Pruned demo-web-canary Deployment & Service',
          '16:32:12 argocd-controller: Application demo-prod Synced & Healthy (v1.11.0)',
        ],
      },
    ],
  }

const LEARNING_SCENARIOS: Scenario[] = [
  POD_SELF_HEAL_SCENARIO,
  ROLLING_UPDATE_SCENARIO,
  CONFIG_CRASHLOOP_SCENARIO,
  KUSTOMIZE_PREVIEW_SCENARIO,
  GITOPS_BOOTSTRAP_SCENARIO,
  DRIFT_RECOVERY_SCENARIO,
  WEB_SERVICE_SCENARIO,
  HPA_AUTOSCALE_SCENARIO,
  CANARY_RELEASE_SCENARIO,
]

export const SCENARIOS = LEARNING_SCENARIOS.map((scenario, index) => ({
  ...scenario,
  title: `${index + 1}. ${scenario.title}`,
}))
