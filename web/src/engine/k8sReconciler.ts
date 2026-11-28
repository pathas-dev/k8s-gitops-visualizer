import * as yaml from 'js-yaml'
import type { ClusterEdge, ClusterNode, ResourceHealth } from '../types/topology'

export type SimResourceKind =
  | 'ingress'
  | 'service'
  | 'deployment'
  | 'configmap'
  | 'hpa'
  | 'pod'
  | 'argocd'

export interface ManagedManifest {
  id: string
  yaml: string
  gitBaselineYaml?: string
}

export interface SimulationRuntime {
  loadLevel: 'normal' | 'spike'
  killedPodIds: string[]
  healGeneration: number
}

export interface ReconcileDiagnostic {
  id: string
  severity: 'warning' | 'error'
  nodeId?: string
  message: string
}

export interface CurlTraceResult {
  ok: boolean
  statusCode: number
  host: string
  path: string
  hops: string[]
  detail: string
  timestamp: string
}

export interface ReconciledTopology {
  nodes: ClusterNode[]
  edges: ClusterEdge[]
  diagnostics: ReconcileDiagnostic[]
  gitOpsStatus: 'Synced' | 'OutOfSync' | 'Progressing' | 'Degraded'
  nodeToManifestId: Record<string, string>
  podToDeploymentManifestId: Record<string, string>
}

export type StarterTemplateId = 'basic-web' | 'empty' | 'hpa-stack' | 'canary-dual'

export interface StarterTemplateMeta {
  id: StarterTemplateId
  label: string
  description: string
}

export const STARTER_TEMPLATES: StarterTemplateMeta[] = [
  {
    id: 'basic-web',
    label: '기본 웹앱',
    description: 'Ingress → Service → Deployment(2 Pods) + Argo CD',
  },
  {
    id: 'empty',
    label: '빈 클러스터',
    description: '아무 리소스 없이 처음부터 직접 조립',
  },
  {
    id: 'hpa-stack',
    label: 'HPA 스택',
    description: 'ConfigMap + HPA(CPU 60%) 자동 확장 구성',
  },
  {
    id: 'canary-dual',
    label: 'Canary 2-트랙',
    description: '/는 Stable, /canary는 Canary로 연결',
  },
]

interface K8sDoc {
  apiVersion?: string
  kind?: string
  metadata?: {
    name?: string
    namespace?: string
    labels?: Record<string, string>
    annotations?: Record<string, string>
  }
  spec?: Record<string, unknown>
  data?: Record<string, unknown>
}

export type ParsedManifestResult =
  | {
      ok: true
      kind: SimResourceKind
      rawKind: string
      name: string
      namespace: string
      doc: K8sDoc
    }
  | {
      ok: false
      error: string
      line?: number
    }

function mapRawKind(rawKind: string): SimResourceKind | null {
  switch (rawKind.trim()) {
    case 'Ingress':
    case 'HTTPRoute':
      return 'ingress'
    case 'Service':
      return 'service'
    case 'Deployment':
      return 'deployment'
    case 'ConfigMap':
      return 'configmap'
    case 'HorizontalPodAutoscaler':
    case 'HPA':
      return 'hpa'
    case 'Pod':
      return 'pod'
    case 'Application':
      return 'argocd'
    default:
      return null
  }
}

export function parseManifestYaml(yamlText: string): ParsedManifestResult {
  try {
    const loaded = yaml.load(yamlText)
    if (!loaded || typeof loaded !== 'object' || Array.isArray(loaded)) {
      return { ok: false, error: '최상위 YAML 객체(apiVersion, kind, metadata)가 필요합니다.' }
    }
    const doc = loaded as K8sDoc
    if (typeof doc.kind !== 'string' || !doc.kind.trim()) {
      return { ok: false, error: '필수 항목 "kind"가 비어 있습니다.' }
    }
    const mappedKind = mapRawKind(doc.kind)
    if (!mappedKind) {
      return {
        ok: false,
        error: `시뮬레이터에서 지원하지 않는 kind입니다: ${doc.kind}`,
      }
    }
    const name = doc.metadata?.name
    if (typeof name !== 'string' || !name.trim()) {
      return { ok: false, error: '필수 항목 "metadata.name"이 비어 있습니다.' }
    }
    const defaultNs = mappedKind === 'argocd' ? 'argocd' : 'demo-prod'
    const namespace =
      typeof doc.metadata?.namespace === 'string' && doc.metadata.namespace.trim()
        ? doc.metadata.namespace.trim()
        : defaultNs

    return {
      ok: true,
      kind: mappedKind,
      rawKind: doc.kind.trim(),
      name: name.trim(),
      namespace,
      doc,
    }
  } catch (err) {
    if (err instanceof yaml.YAMLException) {
      return {
        ok: false,
        error: err.reason || err.message,
        line: err.mark ? err.mark.line + 1 : undefined,
      }
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'YAML 파싱 오류',
    }
  }
}

function hashShort(input: string, len = 8): string {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const hex = (h >>> 0).toString(16).padStart(8, '0')
  return hex.slice(0, len)
}

function podSuffix(seed: string): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  let h = 2166136261
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  let out = ''
  let val = h >>> 0
  for (let i = 0; i < 5; i += 1) {
    out += chars[val % chars.length]
    val = Math.floor(val / chars.length) + i * 7 + 13
  }
  return out
}

function isLabelSubset(
  selector: Record<string, string> | undefined,
  labels: Record<string, string> | undefined,
): boolean {
  if (!selector || Object.keys(selector).length === 0) return false
  if (!labels) return false
  return Object.entries(selector).every(([k, v]) => String(labels[k]) === String(v))
}

function canonicalizeYaml(text: string): string | null {
  try {
    const obj = yaml.load(text)
    if (!obj || typeof obj !== 'object') return null
    return yaml.dump(obj, { sortKeys: true, lineWidth: -1, noRefs: true })
  } catch {
    return null
  }
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {}
}

function asStringLabels(val: unknown): Record<string, string> {
  const rec = asRecord(val)
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = String(v)
    }
  }
  return out
}

function nextUniqueName(base: string, existingNames: Set<string>): string {
  if (!existingNames.has(base)) return base
  let idx = 2
  while (existingNames.has(`${base}-${idx}`)) idx += 1
  return `${base}-${idx}`
}

export function createDefaultManifest(
  kind: SimResourceKind,
  existingManifests: ManagedManifest[],
): ManagedManifest {
  const existingNames = new Set<string>()
  let preferredApp = 'demo-web'
  let preferredService = 'demo-web-svc'
  let preferredDeploy = 'demo-web'

  for (const m of existingManifests) {
    const parsed = parseManifestYaml(m.yaml)
    if (!parsed.ok) continue
    existingNames.add(parsed.name)
    if (parsed.kind === 'deployment') {
      preferredDeploy = parsed.name
      const tpl = asRecord(asRecord(parsed.doc.spec).template)
      const labels = asStringLabels(asRecord(tpl.metadata).labels)
      if (labels.app) preferredApp = labels.app
    }
    if (parsed.kind === 'service') {
      preferredService = parsed.name
    }
  }

  const uid = `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`

  switch (kind) {
    case 'ingress': {
      const name = nextUniqueName('demo-web-ingress', existingNames)
      const host = name === 'demo-web-ingress' ? 'prod.localhost' : `${name}.localhost`
      return {
        id: uid,
        yaml: `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ${name}
  namespace: demo-prod
spec:
  ingressClassName: traefik
  rules:
    - host: ${host}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: ${preferredService}
                port:
                  number: 80`,
      }
    }

    case 'service': {
      const name = nextUniqueName('demo-web-svc', existingNames)
      return {
        id: uid,
        yaml: `apiVersion: v1
kind: Service
metadata:
  name: ${name}
  namespace: demo-prod
spec:
  type: ClusterIP
  selector:
    app: ${preferredApp}
  ports:
    - name: http
      port: 80
      targetPort: 8080`,
      }
    }

    case 'deployment': {
      const name = nextUniqueName('demo-web', existingNames)
      const appLabel = name === 'demo-web' ? 'demo-web' : name
      return {
        id: uid,
        yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
  namespace: demo-prod
spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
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
          image: ghcr.io/demo/web-echo:v1.4.2
          ports:
            - containerPort: 8080
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080
            periodSeconds: 3`,
      }
    }

    case 'configmap': {
      const name = nextUniqueName('demo-web-config', existingNames)
      return {
        id: uid,
        yaml: `apiVersion: v1
kind: ConfigMap
metadata:
  name: ${name}
  namespace: demo-prod
data:
  UPSTREAM_PORT: "8080"
  LOG_LEVEL: "info"
  APP_ENV: "production"`,
      }
    }

    case 'hpa': {
      const name = nextUniqueName('demo-web-hpa', existingNames)
      return {
        id: uid,
        yaml: `apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: ${name}
  namespace: demo-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: ${preferredDeploy}
  minReplicas: 2
  maxReplicas: 6
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60`,
      }
    }

    case 'pod': {
      const name = nextUniqueName('standalone-pod', existingNames)
      return {
        id: uid,
        yaml: `apiVersion: v1
kind: Pod
metadata:
  name: ${name}
  namespace: demo-prod
  labels:
    app: ${preferredApp}
spec:
  containers:
    - name: web
      image: ghcr.io/demo/web-echo:v1.4.2
      ports:
        - containerPort: 8080
      readinessProbe:
        httpGet:
          path: /healthz
          port: 8080`,
      }
    }

    case 'argocd':
    default: {
      const name = nextUniqueName('demo-prod', existingNames)
      return {
        id: uid,
        yaml: `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: ${name}
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/pathas-dev/k8s-gitops-visualizer.git
    targetRevision: HEAD
    path: lab/gitops/overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: demo-prod
  syncPolicy:
    automated:
      prune: true
      selfHeal: true`,
      }
    }
  }
}

function withGitBaseline(items: ManagedManifest[]): ManagedManifest[] {
  return items.map((item) => ({ ...item, gitBaselineYaml: item.yaml }))
}

export function buildStarterTemplate(id: StarterTemplateId): ManagedManifest[] {
  if (id === 'empty') return []

  if (id === 'basic-web') {
    const list: ManagedManifest[] = [
      {
        id: 'tpl-ing',
        yaml: createDefaultManifest('ingress', []).yaml,
      },
      {
        id: 'tpl-svc',
        yaml: createDefaultManifest('service', []).yaml,
      },
      {
        id: 'tpl-dep',
        yaml: createDefaultManifest('deployment', []).yaml,
      },
      {
        id: 'tpl-argo',
        yaml: createDefaultManifest('argocd', []).yaml,
      },
    ]
    return withGitBaseline(list)
  }

  if (id === 'hpa-stack') {
    const list: ManagedManifest[] = [
      {
        id: 'tpl-ing',
        yaml: createDefaultManifest('ingress', []).yaml,
      },
      {
        id: 'tpl-svc',
        yaml: createDefaultManifest('service', []).yaml,
      },
      {
        id: 'tpl-cfg',
        yaml: createDefaultManifest('configmap', []).yaml,
      },
      {
        id: 'tpl-dep',
        yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: demo-web
  namespace: demo-prod
spec:
  replicas: 2
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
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
          image: ghcr.io/demo/web-echo:v1.4.2
          ports:
            - containerPort: 8080
          envFrom:
            - configMapRef:
                name: demo-web-config
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080`,
      },
      {
        id: 'tpl-hpa',
        yaml: createDefaultManifest('hpa', []).yaml,
      },
      {
        id: 'tpl-argo',
        yaml: createDefaultManifest('argocd', []).yaml,
      },
    ]
    return withGitBaseline(list)
  }

  // canary-dual
  const list: ManagedManifest[] = [
    {
      id: 'tpl-ing-can',
      yaml: `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: demo-web-ingress
  namespace: demo-prod
spec:
  ingressClassName: traefik
  rules:
    - host: prod.localhost
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: demo-web-stable
                port:
                  number: 80
          - path: /canary
            pathType: Prefix
            backend:
              service:
                name: demo-web-canary
                port:
                  number: 80`,
    },
    {
      id: 'tpl-svc-stable',
      yaml: `apiVersion: v1
kind: Service
metadata:
  name: demo-web-stable
  namespace: demo-prod
spec:
  type: ClusterIP
  selector:
    app: demo-web-stable
  ports:
    - port: 80
      targetPort: 8080`,
    },
    {
      id: 'tpl-svc-canary',
      yaml: `apiVersion: v1
kind: Service
metadata:
  name: demo-web-canary
  namespace: demo-prod
spec:
  type: ClusterIP
  selector:
    app: demo-web-canary
  ports:
    - port: 80
      targetPort: 8080`,
    },
    {
      id: 'tpl-dep-stable',
      yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: demo-web-stable
  namespace: demo-prod
spec:
  replicas: 2
  selector:
    matchLabels:
      app: demo-web-stable
  template:
    metadata:
      labels:
        app: demo-web-stable
    spec:
      containers:
        - name: web
          image: ghcr.io/demo/web-echo:v1.4.2
          ports:
            - containerPort: 8080`,
    },
    {
      id: 'tpl-dep-canary',
      yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: demo-web-canary
  namespace: demo-prod
spec:
  replicas: 1
  selector:
    matchLabels:
      app: demo-web-canary
  template:
    metadata:
      labels:
        app: demo-web-canary
    spec:
      containers:
        - name: web
          image: ghcr.io/demo/web-echo:v2.0.0-rc1
          ports:
            - containerPort: 8080`,
    },
    {
      id: 'tpl-argo',
      yaml: createDefaultManifest('argocd', []).yaml,
    },
  ]
  return withGitBaseline(list)
}

interface ParsedEntry {
  manifest: ManagedManifest
  parsed: Extract<ParsedManifestResult, { ok: true }>
  nodeId: string
  drifted: boolean
}

interface InternalPodRecord {
  nodeId: string
  name: string
  namespace: string
  labels: Record<string, string>
  ready: boolean
  health: ResourceHealth
  imageTag: string
  metrics?: string
  summary: string
  yaml: string
  ownerRsNodeId?: string
  ownerDeploymentManifestId?: string
  standaloneManifestId?: string
}

export function reconcileCluster(
  manifests: ManagedManifest[],
  runtime: SimulationRuntime,
): ReconciledTopology {
  const nodes: ClusterNode[] = []
  const edges: ClusterEdge[] = []
  const diagnostics: ReconcileDiagnostic[] = []
  const nodeToManifestId: Record<string, string> = {}
  const podToDeploymentManifestId: Record<string, string> = {}

  const entriesByKind: Record<SimResourceKind, ParsedEntry[]> = {
    ingress: [],
    service: [],
    deployment: [],
    configmap: [],
    hpa: [],
    pod: [],
    argocd: [],
  }

  let parseErrorCount = 0

  for (const manifest of manifests) {
    const parsed = parseManifestYaml(manifest.yaml)
    if (!parsed.ok) {
      const errId = `err-${manifest.id}`
      nodeToManifestId[errId] = manifest.id
      diagnostics.push({
        id: `diag-parse-${manifest.id}`,
        severity: 'error',
        nodeId: errId,
        message: `YAML 구문 오류${parsed.line ? ` (L${parsed.line})` : ''}: ${parsed.error}`,
      })
      nodes.push({
        id: errId,
        name: `invalid-${manifest.id.slice(-5)}`,
        kind: 'configmap',
        namespace: 'error',
        position: [4.25, 0.6, -5.2 - parseErrorCount * 2.0],
        health: 'degraded',
        metrics: 'YAML Error',
        summary: `YAML 파싱 실패: ${parsed.error}`,
        yaml: manifest.yaml,
      })
      parseErrorCount += 1
      continue
    }

    const baseNorm = manifest.gitBaselineYaml ? canonicalizeYaml(manifest.gitBaselineYaml) : null
    const currNorm = canonicalizeYaml(manifest.yaml)
    const drifted = Boolean(baseNorm && currNorm && baseNorm !== currNorm)

    entriesByKind[parsed.kind].push({
      manifest,
      parsed,
      nodeId: `m-${manifest.id}`,
      drifted,
    })
  }

  // 1. ConfigMaps & health check
  const configMapHealth = new Map<string, { broken: boolean; portVal?: string }>()
  entriesByKind.configmap.forEach((entry, idx) => {
    const data = asRecord(entry.parsed.doc.data)
    const portRaw = data.UPSTREAM_PORT
    const brokenPort =
      portRaw !== undefined && !/^\d+$/.test(String(portRaw).trim())
    const key = `${entry.parsed.namespace}/${entry.parsed.name}`
    configMapHealth.set(key, {
      broken: brokenPort,
      portVal: portRaw !== undefined ? String(portRaw) : undefined,
    })

    const health: ResourceHealth = brokenPort
      ? 'degraded'
      : entry.drifted
        ? 'out-of-sync'
        : 'synced'

    if (brokenPort) {
      diagnostics.push({
        id: `diag-cfg-${entry.manifest.id}`,
        severity: 'error',
        nodeId: entry.nodeId,
        message: `ConfigMap ${entry.parsed.name}: UPSTREAM_PORT="${String(portRaw)}" 값이 숫자가 아닙니다 (CrashLoop 유발).`,
      })
    }

    nodeToManifestId[entry.nodeId] = entry.manifest.id
    nodes.push({
      id: entry.nodeId,
      name: entry.parsed.name,
      kind: 'configmap',
      namespace: entry.parsed.namespace,
      position: [5.15, 0.6, -3.45 - idx * 2.0],
      health,
      metrics: brokenPort
        ? 'ParseError'
        : portRaw !== undefined
          ? `PORT="${String(portRaw)}"`
          : `${Object.keys(data).length} keys`,
      summary: brokenPort
        ? `잘못된 UPSTREAM_PORT("${String(portRaw)}") 값 때문에 마운트한 Pod가 CrashLoop에 빠집니다.`
        : '환경 변수 및 설정 값을 보관하는 ConfigMap입니다.',
      yaml: entry.manifest.yaml,
    })
  })

  // 2. HPA map (tracks target deployment scaling)
  const hpaByTargetKey = new Map<
    string,
    { entry: ParsedEntry; min: number; max: number; targetCpu: number }
  >()
  entriesByKind.hpa.forEach((entry, idx) => {
    const spec = asRecord(entry.parsed.doc.spec)
    const ref = asRecord(spec.scaleTargetRef)
    const targetName = typeof ref.name === 'string' ? ref.name : ''
    const min = typeof spec.minReplicas === 'number' ? Math.max(0, spec.minReplicas) : 1
    const max = typeof spec.maxReplicas === 'number' ? Math.max(min, spec.maxReplicas) : 6
    const metricsArr = Array.isArray(spec.metrics) ? spec.metrics : []
    const firstMetric = asRecord(metricsArr[0])
    const resourceMetric = asRecord(firstMetric.resource)
    const targetObj = asRecord(resourceMetric.target)
    const targetCpu =
      typeof targetObj.averageUtilization === 'number' && targetObj.averageUtilization > 0
        ? targetObj.averageUtilization
        : 60

    if (targetName) {
      hpaByTargetKey.set(`${entry.parsed.namespace}/${targetName}`, {
        entry,
        min,
        max,
        targetCpu,
      })
    }

    const hasMatchingDeploy = entriesByKind.deployment.some(
      (d) => d.parsed.namespace === entry.parsed.namespace && d.parsed.name === targetName,
    )
    if (!hasMatchingDeploy) {
      diagnostics.push({
        id: `diag-hpa-${entry.manifest.id}`,
        severity: 'warning',
        nodeId: entry.nodeId,
        message: `HPA ${entry.parsed.name}: scaleTargetRef 대상 Deployment "${targetName || '(없음)'}"을(를) 찾을 수 없습니다.`,
      })
    }

    const cpuNow = runtime.loadLevel === 'spike' ? 86 : 24
    const health: ResourceHealth = !hasMatchingDeploy
      ? 'degraded'
      : runtime.loadLevel === 'spike'
        ? 'out-of-sync'
        : entry.drifted
          ? 'out-of-sync'
          : 'synced'

    nodeToManifestId[entry.nodeId] = entry.manifest.id
    nodes.push({
      id: entry.nodeId,
      name: entry.parsed.name,
      kind: 'hpa',
      namespace: entry.parsed.namespace,
      position: [1.45, 0.8, -4.85 - idx * 2.0],
      health,
      replicas: `${min}~${max}`,
      metrics: `CPU ${cpuNow}% / ${targetCpu}%`,
      summary: hasMatchingDeploy
        ? `Deployment ${targetName}의 CPU 사용률이 ${targetCpu}%를 넘으면 ${min}~${max}개 사이로 자동 확장합니다.`
        : `대상 Deployment("${targetName}")가 없어 스케일링을 수행할 수 없습니다.`,
      yaml: entry.manifest.yaml,
    })

    if (hasMatchingDeploy) {
      const targetDep = entriesByKind.deployment.find(
        (d) => d.parsed.namespace === entry.parsed.namespace && d.parsed.name === targetName,
      )
      if (targetDep) {
        edges.push({
          id: `e-hpa-${entry.nodeId}-${targetDep.nodeId}`,
          from: entry.nodeId,
          to: targetDep.nodeId,
          kind: 'owns',
          active: runtime.loadLevel === 'spike',
          label: runtime.loadLevel === 'spike' ? 'Scale Out' : `Target ${targetCpu}%`,
        })
      }
    }
  })

  // 3. Deployments -> ReplicaSets -> Pods
  const allPods: InternalPodRecord[] = []
  const depCount = entriesByKind.deployment.length

  entriesByKind.deployment.forEach((entry, idx) => {
    const spec = asRecord(entry.parsed.doc.spec)
    const baseReplicas =
      typeof spec.replicas === 'number' && Number.isFinite(spec.replicas)
        ? Math.max(0, Math.min(6, Math.round(spec.replicas)))
        : 1

    const hpaInfo = hpaByTargetKey.get(`${entry.parsed.namespace}/${entry.parsed.name}`)
    const effectiveReplicas =
      hpaInfo && runtime.loadLevel === 'spike'
        ? Math.min(
            6,
            Math.max(
              hpaInfo.min,
              Math.min(hpaInfo.max, Math.ceil((Math.max(1, baseReplicas) * 92) / hpaInfo.targetCpu)),
            ),
          )
        : baseReplicas

    const selectorLabels = asStringLabels(asRecord(spec.selector).matchLabels)
    const template = asRecord(spec.template)
    const templateLabels = asStringLabels(asRecord(template.metadata).labels)
    const templateSpec = asRecord(template.spec)
    const containers = Array.isArray(templateSpec.containers) ? templateSpec.containers : []
    const container0 = asRecord(containers[0])
    const imageFull = typeof container0.image === 'string' ? container0.image : 'nginx:latest'
    const imageTag = imageFull.includes(':') ? imageFull.split(':').pop() || 'latest' : 'latest'

    const probe = asRecord(container0.readinessProbe)
    const probePath = String(asRecord(probe.httpGet).path ?? '/healthz')
    const probeFails = /fail|error|500|bad/i.test(probePath) || /broken|bad|fail/i.test(imageTag)

    // Check ConfigMap refs via envFrom
    const envFrom = Array.isArray(container0.envFrom) ? container0.envFrom : []
    let brokenConfigRef: string | null = null
    let missingConfigRef: string | null = null
    for (const refItem of envFrom) {
      const cfgName = asRecord(asRecord(refItem).configMapRef).name
      if (typeof cfgName === 'string' && cfgName.trim()) {
        const cfgState = configMapHealth.get(`${entry.parsed.namespace}/${cfgName.trim()}`)
        const matchedCfg = entriesByKind.configmap.find(
          (c) => c.parsed.namespace === entry.parsed.namespace && c.parsed.name === cfgName.trim(),
        )
        if (matchedCfg) {
          edges.push({
            id: `e-cfg-${matchedCfg.nodeId}-${entry.nodeId}`,
            from: matchedCfg.nodeId,
            to: entry.nodeId,
            kind: 'owns',
            active: true,
          })
        } else {
          missingConfigRef = cfgName.trim()
        }
        if (cfgState?.broken) {
          brokenConfigRef = cfgName.trim()
        }
      }
    }

    const selectorMismatch = !isLabelSubset(selectorLabels, templateLabels)
    if (selectorMismatch) {
      diagnostics.push({
        id: `diag-dep-sel-${entry.manifest.id}`,
        severity: 'error',
        nodeId: entry.nodeId,
        message: `Deployment ${entry.parsed.name}: spec.selector.matchLabels가 template.metadata.labels와 일치하지 않습니다.`,
      })
    }
    if (missingConfigRef) {
      diagnostics.push({
        id: `diag-dep-cfgmiss-${entry.manifest.id}`,
        severity: 'warning',
        nodeId: entry.nodeId,
        message: `Deployment ${entry.parsed.name}: 참조한 ConfigMap "${missingConfigRef}"이(가) 클러스터에 없습니다.`,
      })
    }
    if (brokenConfigRef) {
      diagnostics.push({
        id: `diag-dep-cfgbad-${entry.manifest.id}`,
        severity: 'error',
        nodeId: entry.nodeId,
        message: `Deployment ${entry.parsed.name}: ConfigMap "${brokenConfigRef}" 오류로 Pod가 CrashLoopBackOff 상태입니다.`,
      })
    }
    if (probeFails) {
      diagnostics.push({
        id: `diag-dep-probe-${entry.manifest.id}`,
        severity: 'error',
        nodeId: entry.nodeId,
        message: `Deployment ${entry.parsed.name}: ReadinessProbe(${probePath}) 또는 이미지(${imageTag}) 오류로 Pod가 Ready 되지 못했습니다.`,
      })
    }

    const zBase = depCount <= 1 ? -0.95 : idx === 0 ? -1.25 : 2.15 + (idx - 1) * 2.5
    const rsZ = depCount <= 1 ? -0.15 : idx === 0 ? -1.05 : 3.65 + (idx - 1) * 2.5
    const rsHash = hashShort(`${imageFull}|${JSON.stringify(templateLabels)}`)
    const rsNodeId = `rs-${entry.manifest.id}`
    const rsName = `${entry.parsed.name}-${rsHash}`

    let readyPodsCount = 0
    if (!selectorMismatch) {
      for (let i = 0; i < effectiveReplicas; i += 1) {
        const podId = `pod-${entry.manifest.id}-${i}`
        const isKilled = runtime.killedPodIds.includes(podId)
        const suffix = podSuffix(`${entry.manifest.id}-${rsHash}-${i}-${runtime.healGeneration}`)
        const podName = `${rsName}-${suffix}`

        const podBroken = Boolean(brokenConfigRef || probeFails)
        const podReady = !isKilled && !podBroken
        if (podReady) readyPodsCount += 1

        const podHealth: ResourceHealth = isKilled
          ? 'terminating'
          : podBroken
            ? 'degraded'
            : entry.drifted
              ? 'out-of-sync'
              : 'synced'

        const podPhase = isKilled
          ? 'Terminating'
          : podBroken
            ? 'CrashLoopBackOff'
            : 'Running'

        podToDeploymentManifestId[podId] = entry.manifest.id
        allPods.push({
          nodeId: podId,
          name: podName,
          namespace: entry.parsed.namespace,
          labels: templateLabels,
          ready: podReady,
          health: podHealth,
          imageTag,
          metrics: isKilled
            ? 'SIGTERM (자가치유 중)'
            : podBroken
              ? 'CrashLoop'
              : runtime.loadLevel === 'spike'
                ? 'CPU 78%'
                : 'Ready',
          summary: isKilled
            ? '강제 종료 중입니다. 상위 ReplicaSet이 즉시 교체 Pod를 기동합니다.'
            : podBroken
              ? '설정 또는 ReadinessProbe 실패로 Ready 상태가 되지 못해 Service 트래픽에서 제외되었습니다.'
              : `${entry.parsed.name} ReplicaSet이 유지 중인 실행 Pod입니다.`,
          yaml: yaml.dump(
            {
              apiVersion: 'v1',
              kind: 'Pod',
              metadata: {
                name: podName,
                namespace: entry.parsed.namespace,
                labels: templateLabels,
              },
              spec: {
                nodeName: `k3d-agent-${i % 2}`,
                containers: [{ name: String(container0.name || 'web'), image: imageFull }],
              },
              status: {
                phase: podPhase,
                conditions: [{ type: 'Ready', status: podReady ? 'True' : 'False' }],
              },
            },
            { lineWidth: -1, noRefs: true },
          ),
          ownerRsNodeId: rsNodeId,
          ownerDeploymentManifestId: entry.manifest.id,
        })
      }
    }

    const depHealth: ResourceHealth = selectorMismatch || brokenConfigRef || probeFails
      ? 'degraded'
      : readyPodsCount < effectiveReplicas
        ? 'degraded'
        : entry.drifted
          ? 'out-of-sync'
          : hpaInfo && runtime.loadLevel === 'spike'
            ? 'syncing'
            : 'synced'

    const depX = depCount <= 1 ? -0.05 : idx === 0 ? 0.15 : 0.45
    const rsX = depCount <= 1 ? 2.95 : idx === 0 ? 2.85 : 3.35

    nodeToManifestId[entry.nodeId] = entry.manifest.id
    nodes.push({
      id: entry.nodeId,
      name: entry.parsed.name,
      kind: 'deployment',
      namespace: entry.parsed.namespace,
      position: [depX, 0.9, zBase],
      health: depHealth,
      replicas: `${readyPodsCount}/${effectiveReplicas}`,
      imageTag,
      metrics: entry.drifted ? 'Drift' : hpaInfo && runtime.loadLevel === 'spike' ? 'HPA Scaled' : undefined,
      summary: selectorMismatch
        ? 'selector.matchLabels가 template.labels를 포함하지 않아 Pod를 관리할 수 없습니다.'
        : `목표 ${effectiveReplicas}개(Ready ${readyPodsCount}개)를 관리하는 Deployment입니다.`,
      yaml: entry.manifest.yaml,
    })

    if (!selectorMismatch) {
      nodeToManifestId[rsNodeId] = entry.manifest.id
      nodes.push({
        id: rsNodeId,
        name: rsName,
        kind: 'replicaset',
        namespace: entry.parsed.namespace,
        position: [rsX, 0.7, rsZ],
        health: depHealth,
        replicas: `${readyPodsCount}/${effectiveReplicas}`,
        imageTag,
        summary: `${entry.parsed.name}의 현재 리비전(${rsHash}) ReplicaSet입니다.`,
        yaml: yaml.dump(
          {
            apiVersion: 'apps/v1',
            kind: 'ReplicaSet',
            metadata: {
              name: rsName,
              namespace: entry.parsed.namespace,
              ownerReferences: [{ kind: 'Deployment', name: entry.parsed.name }],
            },
            spec: { replicas: effectiveReplicas, selector: { matchLabels: selectorLabels } },
            status: { replicas: effectiveReplicas, readyReplicas: readyPodsCount },
          },
          { lineWidth: -1, noRefs: true },
        ),
      })

      edges.push({
        id: `e-dep-rs-${entry.nodeId}-${rsNodeId}`,
        from: entry.nodeId,
        to: rsNodeId,
        kind: 'owns',
        active: true,
      })
    }
  })

  // 4. Standalone Pods
  entriesByKind.pod.forEach((entry) => {
    const spec = asRecord(entry.parsed.doc.spec)
    const labels = asStringLabels(entry.parsed.doc.metadata?.labels)
    const containers = Array.isArray(spec.containers) ? spec.containers : []
    const c0 = asRecord(containers[0])
    const imageFull = typeof c0.image === 'string' ? c0.image : 'nginx:latest'
    const imageTag = imageFull.includes(':') ? imageFull.split(':').pop() || 'latest' : 'latest'
    const isKilled = runtime.killedPodIds.includes(entry.nodeId)
    const ready = !isKilled

    if (isKilled) {
      diagnostics.push({
        id: `diag-standalone-kill-${entry.manifest.id}`,
        severity: 'warning',
        nodeId: entry.nodeId,
        message: `단독 Pod ${entry.parsed.name}은(는) ReplicaSet이 없어 종료 후 자동 복구되지 않습니다.`,
      })
    }

    nodeToManifestId[entry.nodeId] = entry.manifest.id
    allPods.push({
      nodeId: entry.nodeId,
      name: entry.parsed.name,
      namespace: entry.parsed.namespace,
      labels,
      ready,
      health: isKilled ? 'terminating' : entry.drifted ? 'out-of-sync' : 'synced',
      imageTag,
      metrics: isKilled ? 'Terminated (No RS)' : 'Standalone',
      summary: isKilled
        ? '상위 ReplicaSet이 없는 단독 Pod이므로 종료되면 그대로 사라집니다.'
        : 'Deployment 없이 직접 배포된 단독 Pod입니다.',
      yaml: entry.manifest.yaml,
      standaloneManifestId: entry.manifest.id,
    })
  })

  // Position all Pods cleanly at x = 6.65 without clipping the right rail
  const totalPods = allPods.length
  const podSpacing = totalPods === 2 ? 3.2 : totalPods > 4 ? 1.9 : 2.65
  allPods.forEach((p, i) => {
    const zPos = Number(((i - (totalPods - 1) / 2) * podSpacing + 0.15).toFixed(2))
    nodes.push({
      id: p.nodeId,
      name: p.name,
      kind: 'pod',
      namespace: p.namespace,
      position: [6.65, 0.5, zPos],
      health: p.health,
      imageTag: p.imageTag,
      metrics: p.metrics,
      summary: p.summary,
      yaml: p.yaml,
    })

    if (p.ownerRsNodeId) {
      edges.push({
        id: `e-rs-pod-${p.ownerRsNodeId}-${p.nodeId}`,
        from: p.ownerRsNodeId,
        to: p.nodeId,
        kind: 'owns',
        active: p.ready,
      })
    }
  })

  // 5. Services -> match Ready Pods via spec.selector
  const svcCount = entriesByKind.service.length
  const serviceMapByKey = new Map<string, { entry: ParsedEntry; readyTargets: InternalPodRecord[] }>()

  entriesByKind.service.forEach((entry, idx) => {
    const spec = asRecord(entry.parsed.doc.spec)
    const selector = asStringLabels(spec.selector)
    const matchedPods = allPods.filter(
      (p) => p.namespace === entry.parsed.namespace && isLabelSubset(selector, p.labels),
    )
    const readyTargets = matchedPods.filter((p) => p.ready)

    serviceMapByKey.set(`${entry.parsed.namespace}/${entry.parsed.name}`, {
      entry,
      readyTargets,
    })

    if (readyTargets.length === 0) {
      diagnostics.push({
        id: `diag-svc-${entry.manifest.id}`,
        severity: 'warning',
        nodeId: entry.nodeId,
        message: `Service ${entry.parsed.name}: selector(${JSON.stringify(selector)})와 일치하는 Ready Pod가 0개입니다 (503 발생).`,
      })
    }

    const svcX = svcCount <= 1 ? -1.55 : -2.35
    const zPos = svcCount <= 1 ? 1.55 : Number((0.15 + idx * 3.35).toFixed(2))
    const health: ResourceHealth =
      readyTargets.length === 0
        ? 'degraded'
        : entry.drifted
          ? 'out-of-sync'
          : 'synced'

    nodeToManifestId[entry.nodeId] = entry.manifest.id
    nodes.push({
      id: entry.nodeId,
      name: entry.parsed.name,
      kind: 'service',
      namespace: entry.parsed.namespace,
      position: [svcX, 0.6, zPos],
      health,
      metrics: `${readyTargets.length} Endpoints`,
      summary:
        readyTargets.length > 0
          ? `selector와 일치하는 ${readyTargets.length}개 Ready Pod로 트래픽을 분산합니다.`
          : '연결된 Ready Endpoint Pod가 없어 트래픽을 전달할 수 없습니다.',
      yaml: entry.manifest.yaml,
    })

    for (const p of readyTargets) {
      edges.push({
        id: `e-svc-pod-${entry.nodeId}-${p.nodeId}`,
        from: entry.nodeId,
        to: p.nodeId,
        kind: 'traffic',
        active: true,
      })
    }
  })

  // 6. Ingress and HTTPRoute reference Service backends
  const ingCount = entriesByKind.ingress.length
  entriesByKind.ingress.forEach((entry, idx) => {
    const spec = asRecord(entry.parsed.doc.spec)
    const rules = Array.isArray(spec.rules) ? spec.rules : []
    const isHttpRoute = entry.parsed.rawKind === 'HTTPRoute'
    const hostList: string[] = isHttpRoute && Array.isArray(spec.hostnames)
      ? spec.hostnames.filter((host): host is string => typeof host === 'string')
      : []
    const backendTargets: Array<{ name: string; port?: number; weight?: number }> = []

    // shortcut: the HTTPRoute canary demo sends GET / through a single rule. Add a request matcher before simulating multiple rules.
    for (const r of isHttpRoute ? rules.slice(0, 1) : rules) {
      const ruleObj = asRecord(r)
      if (isHttpRoute) {
        for (const ref of Array.isArray(ruleObj.backendRefs) ? ruleObj.backendRefs : []) {
          const backend = asRecord(ref)
          if (typeof backend.name !== 'string' || !backend.name.trim()) continue
          if ((backend.kind && backend.kind !== 'Service') || backend.group ||
              (backend.namespace && backend.namespace !== entry.parsed.namespace)) continue
          const weight = typeof backend.weight === 'number' && Number.isInteger(backend.weight) && backend.weight >= 0
            ? backend.weight
            : 1
          backendTargets.push({
            name: backend.name,
            port: typeof backend.port === 'number' ? backend.port : undefined,
            weight,
          })
        }
        continue
      }

      if (typeof ruleObj.host === 'string') hostList.push(ruleObj.host)
      const paths = asRecord(ruleObj.http).paths
      for (const p of Array.isArray(paths) ? paths : []) {
        const svc = asRecord(asRecord(asRecord(p).backend).service)
        if (typeof svc.name === 'string' && svc.name.trim()) {
          const portNum = asRecord(svc.port).number
          backendTargets.push({
            name: svc.name.trim(),
            port: typeof portNum === 'number' ? portNum : undefined,
          })
        }
      }
    }

    let resolvedCount = 0
    const missingServices: string[] = []

    for (const [backendIndex, target] of backendTargets.entries()) {
      const svcMatch = serviceMapByKey.get(`${entry.parsed.namespace}/${target.name}`)
      if (svcMatch) {
        resolvedCount += 1
        edges.push({
          id: `e-ing-svc-${entry.nodeId}-${svcMatch.entry.nodeId}-${backendIndex}`,
          from: entry.nodeId,
          to: svcMatch.entry.nodeId,
          kind: 'traffic',
          active: svcMatch.readyTargets.length > 0 && target.weight !== 0,
          label: target.weight !== undefined ? `Weight ${target.weight}` : target.port ? `HTTP :${target.port}` : 'HTTP',
          weight: target.weight,
        })
      } else {
        missingServices.push(target.name)
      }
    }

    if (backendTargets.length === 0 || missingServices.length > 0) {
      diagnostics.push({
        id: `diag-ing-${entry.manifest.id}`,
        severity: 'error',
        nodeId: entry.nodeId,
        message:
          missingServices.length > 0
            ? `${entry.parsed.rawKind} ${entry.parsed.name}: 대상 Service "${missingServices.join(', ')}"을(를) 찾을 수 없습니다.`
            : `${entry.parsed.rawKind} ${entry.parsed.name}: 연결할 Service 백엔드가 없습니다.`,
      })
    }

    const xPos = ingCount <= 1 ? (entriesByKind.service.length > 1 ? -4.75 : -4.45) : Number(Math.min(-3.4, -4.35 + idx * 0.35).toFixed(2))
    const zPos = ingCount <= 1 ? (entriesByKind.service.length > 1 ? 1.75 : 3.25) : Number((1.75 + idx * 2.25).toFixed(2))
    const health: ResourceHealth =
      missingServices.length > 0 || backendTargets.length === 0
        ? 'degraded'
        : entry.drifted
          ? 'out-of-sync'
          : 'synced'

    nodeToManifestId[entry.nodeId] = entry.manifest.id
    nodes.push({
      id: entry.nodeId,
      name: entry.parsed.name,
      kind: 'ingress',
      apiKind: entry.parsed.rawKind,
      namespace: entry.parsed.namespace,
      position: [xPos, 0.7, zPos],
      health,
      metrics: hostList[0] ?? 'HTTP :80',
      summary:
        resolvedCount > 0
          ? `${hostList.join(', ') || 'HTTP'} 요청을 ${backendTargets.map((b) => b.name).join(', ')} Service로 라우팅합니다.`
          : '연결할 대상 Service가 누락되어 외부 요청을 전달할 수 없습니다.',
      yaml: entry.manifest.yaml,
    })
  })

  // 7. Argo CD Application + Git Drift detection
  const driftedEntries = [
    ...entriesByKind.ingress,
    ...entriesByKind.service,
    ...entriesByKind.deployment,
    ...entriesByKind.configmap,
    ...entriesByKind.hpa,
    ...entriesByKind.pod,
  ].filter((e) => e.drifted)

  entriesByKind.argocd.forEach((entry, idx) => {
    const destNs = asRecord(asRecord(entry.parsed.doc.spec).destination).namespace
    const targetNs = typeof destNs === 'string' && destNs.trim() ? destNs.trim() : 'demo-prod'
    const scopedDrifts = driftedEntries.filter((d) => d.parsed.namespace === targetNs)
    const hasDrift = scopedDrifts.length > 0

    if (hasDrift) {
      diagnostics.push({
        id: `diag-argo-drift-${entry.manifest.id}`,
        severity: 'warning',
        nodeId: entry.nodeId,
        message: `Argo CD OutOfSync: ${scopedDrifts.length}개 리소스가 Git 기준선과 다릅니다 (Self-Heal 가능).`,
      })
    }

    const gitId = `git-${entry.manifest.id}`
    nodeToManifestId[gitId] = entry.manifest.id
    nodes.push({
      id: gitId,
      name: 'gitops/prod',
      kind: 'git',
      namespace: 'github/main',
      position: [-6.35, 0.8, -4.65 - idx * 2.0],
      health: 'synced',
      summary: '현재 시뮬레이터의 "Git 기준 저장" 스냅샷 상태를 나타냅니다.',
      yaml: entry.manifest.yaml,
    })

    nodeToManifestId[entry.nodeId] = entry.manifest.id
    nodes.push({
      id: entry.nodeId,
      name: entry.parsed.name,
      kind: 'argocd',
      namespace: entry.parsed.namespace,
      position: [-2.15, 0.8, -3.55 - idx * 2.0],
      health: hasDrift ? 'out-of-sync' : 'synced',
      metrics: hasDrift ? `Diff (${scopedDrifts.length})` : 'In Sync',
      summary: hasDrift
        ? `${scopedDrifts.length}개 리소스가 Git 기준선과 달라 OutOfSync 상태입니다.`
        : `네임스페이스 ${targetNs} 리소스들이 Git 기준과 100% 일치합니다.`,
      yaml: entry.manifest.yaml,
    })

    edges.push({
      id: `e-git-argo-${entry.nodeId}`,
      from: gitId,
      to: entry.nodeId,
      kind: 'gitops',
      active: true,
      label: hasDrift ? 'Diff Detected' : 'Watch HEAD',
    })

    if (hasDrift) {
      for (const drifted of scopedDrifts) {
        edges.push({
          id: `e-argo-drift-${entry.nodeId}-${drifted.nodeId}`,
          from: entry.nodeId,
          to: drifted.nodeId,
          kind: 'gitops',
          active: true,
          label: 'OutOfSync',
        })
      }
    } else {
      const topTarget = entriesByKind.deployment[0] ?? entriesByKind.ingress[0]
      if (topTarget) {
        edges.push({
          id: `e-argo-sync-${entry.nodeId}-${topTarget.nodeId}`,
          from: entry.nodeId,
          to: topTarget.nodeId,
          kind: 'gitops',
          active: false,
          label: 'Synced',
        })
      }
    }
  })

  // Compute overall GitOps status
  const hasDegraded = nodes.some((n) => n.health === 'degraded' || n.health === 'terminating')
  const hasOutOfSync = nodes.some((n) => n.health === 'out-of-sync')
  const hasSyncing = nodes.some((n) => n.health === 'syncing')
  const gitOpsStatus: ReconciledTopology['gitOpsStatus'] = hasDegraded
    ? 'Degraded'
    : hasOutOfSync
      ? 'OutOfSync'
      : hasSyncing
        ? 'Progressing'
        : 'Synced'

  return {
    nodes,
    edges,
    diagnostics,
    gitOpsStatus,
    nodeToManifestId,
    podToDeploymentManifestId,
  }
}

export type WireResult =
  | {
      ok: true
      updatedManifestId: string
      updatedYaml: string
      summary: string
    }
  | {
      ok: false
      reason: string
    }

export function wireResourcesInYaml(
  source: ManagedManifest,
  target: ManagedManifest,
): WireResult {
  if (source.id === target.id) {
    return { ok: false, reason: '자기 자신과는 연결할 수 없습니다.' }
  }

  const a = parseManifestYaml(source.yaml)
  const b = parseManifestYaml(target.yaml)
  if (!a.ok || !b.ok) {
    return { ok: false, reason: 'YAML 문법 오류가 있는 리소스는 먼저 YAML을 수정해야 연결할 수 있습니다.' }
  }

  const pair = [a, b]
  const ing = pair.find((p) => p.kind === 'ingress')
  const svc = pair.find((p) => p.kind === 'service')
  const dep = pair.find((p) => p.kind === 'deployment')
  const pod = pair.find((p) => p.kind === 'pod')
  const hpa = pair.find((p) => p.kind === 'hpa')
  const cfg = pair.find((p) => p.kind === 'configmap')
  const argo = pair.find((p) => p.kind === 'argocd')

  const manifestOf = (entry: Extract<ParsedManifestResult, { ok: true }>) =>
    entry === a ? source : target

  // 1. Ingress <-> Service
  if (ing && svc) {
    const ingManifest = manifestOf(ing)
    const doc = structuredClone(ing.doc)
    const spec = asRecord(doc.spec)
    const svcPorts = asRecord(svc.doc.spec).ports
    const svcPort = Array.isArray(svcPorts) && typeof asRecord(svcPorts[0]).port === 'number'
      ? Number(asRecord(svcPorts[0]).port)
      : 80

    if (ing.rawKind === 'HTTPRoute') {
      const rules = Array.isArray(spec.rules) && spec.rules.length > 0 ? spec.rules : [{}]
      const firstRule = asRecord(rules[0])
      const refs = Array.isArray(firstRule.backendRefs) ? firstRule.backendRefs : []
      firstRule.backendRefs = [{ name: svc.name, port: svcPort }, ...refs.slice(1)]
      spec.rules = [firstRule, ...rules.slice(1)]
      doc.spec = spec
      return {
        ok: true,
        updatedManifestId: ingManifest.id,
        updatedYaml: yaml.dump(doc, { lineWidth: -1, noRefs: true }),
        summary: `HTTPRoute ${ing.name}의 첫 백엔드를 "${svc.name}:${svcPort}"로 연결했습니다.`,
      }
    }

    const rules = Array.isArray(spec.rules) && spec.rules.length > 0 ? spec.rules : [{ host: 'prod.localhost', http: { paths: [] } }]
    const firstRule = asRecord(rules[0])
    const httpObj = asRecord(firstRule.http)
    const paths = Array.isArray(httpObj.paths) && httpObj.paths.length > 0
      ? httpObj.paths
      : [{ path: '/', pathType: 'Prefix', backend: {} }]
    const firstPath = asRecord(paths[0])

    firstPath.backend = {
      service: {
        name: svc.name,
        port: { number: svcPort },
      },
    }
    paths[0] = firstPath
    httpObj.paths = paths
    firstRule.http = httpObj
    rules[0] = firstRule
    spec.rules = rules
    doc.spec = spec

    return {
      ok: true,
      updatedManifestId: ingManifest.id,
      updatedYaml: yaml.dump(doc, { lineWidth: -1, noRefs: true }),
      summary: `Ingress ${ing.name}의 backend.service.name을 "${svc.name}:${svcPort}"로 연결했습니다.`,
    }
  }

  // 2. Service <-> Deployment or Standalone Pod
  if (svc && (dep || pod)) {
    const svcManifest = manifestOf(svc)
    const workload = dep ?? pod!
    const workloadLabels = dep
      ? asStringLabels(asRecord(asRecord(asRecord(dep.doc.spec).template).metadata).labels)
      : asStringLabels(workload.doc.metadata?.labels)

    const nextSelector =
      Object.keys(workloadLabels).length > 0 ? workloadLabels : { app: workload.name }

    const doc = structuredClone(svc.doc)
    const spec = asRecord(doc.spec)
    spec.selector = nextSelector
    doc.spec = spec

    return {
      ok: true,
      updatedManifestId: svcManifest.id,
      updatedYaml: yaml.dump(doc, { lineWidth: -1, noRefs: true }),
      summary: `Service ${svc.name}의 spec.selector를 ${JSON.stringify(nextSelector)}로 맞춰 ${workload.name}과 연결했습니다.`,
    }
  }

  // 3. HPA <-> Deployment
  if (hpa && dep) {
    const hpaManifest = manifestOf(hpa)
    const doc = structuredClone(hpa.doc)
    const spec = asRecord(doc.spec)
    spec.scaleTargetRef = {
      apiVersion: 'apps/v1',
      kind: 'Deployment',
      name: dep.name,
    }
    doc.spec = spec

    return {
      ok: true,
      updatedManifestId: hpaManifest.id,
      updatedYaml: yaml.dump(doc, { lineWidth: -1, noRefs: true }),
      summary: `HPA ${hpa.name}의 scaleTargetRef를 Deployment "${dep.name}"으로 연결했습니다.`,
    }
  }

  // 4. ConfigMap <-> Deployment
  if (cfg && dep) {
    const depManifest = manifestOf(dep)
    const doc = structuredClone(dep.doc)
    const spec = asRecord(doc.spec)
    const tpl = asRecord(spec.template)
    const tplSpec = asRecord(tpl.spec)
    const containers = Array.isArray(tplSpec.containers) && tplSpec.containers.length > 0
      ? [...tplSpec.containers]
      : [{ name: 'web', image: 'ghcr.io/demo/web-echo:v1.4.2' }]
    const c0 = asRecord(containers[0])
    const envFrom = Array.isArray(c0.envFrom) ? [...c0.envFrom] : []
    const alreadyExists = envFrom.some(
      (item) => asRecord(asRecord(item).configMapRef).name === cfg.name,
    )
    if (!alreadyExists) {
      envFrom.push({ configMapRef: { name: cfg.name } })
    }
    c0.envFrom = envFrom
    containers[0] = c0
    tplSpec.containers = containers
    tpl.spec = tplSpec
    spec.template = tpl
    doc.spec = spec

    return {
      ok: true,
      updatedManifestId: depManifest.id,
      updatedYaml: yaml.dump(doc, { lineWidth: -1, noRefs: true }),
      summary: `Deployment ${dep.name}의 envFrom에 ConfigMap "${cfg.name}"을 마운트했습니다.`,
    }
  }

  // 5. Argo CD Application <-> any workload/network resource
  if (argo) {
    const other = a.kind === 'argocd' ? b : a
    const argoManifest = manifestOf(argo)
    const doc = structuredClone(argo.doc)
    const spec = asRecord(doc.spec)
    const dest = asRecord(spec.destination)
    dest.server = typeof dest.server === 'string' ? dest.server : 'https://kubernetes.default.svc'
    dest.namespace = other.namespace
    spec.destination = dest
    doc.spec = spec

    return {
      ok: true,
      updatedManifestId: argoManifest.id,
      updatedYaml: yaml.dump(doc, { lineWidth: -1, noRefs: true }),
      summary: `Argo CD ${argo.name}의 destination.namespace를 "${other.namespace}"로 맞춰 연결했습니다.`,
    }
  }

  if (ing && (dep || pod)) {
    return {
      ok: false,
      reason: 'Ingress는 Deployment/Pod에 직접 연결할 수 없습니다. 중간에 Service를 거쳐야 합니다.',
    }
  }

  return {
    ok: false,
    reason: `${a.rawKind}와(과) ${b.rawKind} 사이에는 직접 연결 가능한 Kubernetes 필드가 없습니다.`,
  }
}

export function simulateCurlRequest(
  manifests: ManagedManifest[],
  reconciled: ReconciledTopology,
): CurlTraceResult {
  const ts = new Date().toTimeString().slice(0, 8)
  const ingNode = reconciled.nodes.find((n) => n.kind === 'ingress')
  const svcNodes = reconciled.nodes.filter((n) => n.kind === 'service')

  if (ingNode) {
    const host = ingNode.metrics || 'prod.localhost'
    const backends = reconciled.edges.filter((e) => e.kind === 'traffic' && e.from === ingNode.id)
    let outSvcEdge: ClusterEdge | undefined = backends[0]
    if (ingNode.apiKind === 'HTTPRoute') {
      let pick = Math.random() * backends.reduce((total, edge) => total + (edge.weight ?? 1), 0)
      outSvcEdge = backends.find((edge) => {
        pick -= edge.weight ?? 1
        return pick < 0
      })
    }
    if (!outSvcEdge) {
      return {
        ok: false,
        statusCode: 503,
        host,
        path: '/',
        hops: [host, ingNode.name, 'No Backend Service'],
        detail: `503 Service Unavailable — ${ingNode.apiKind ?? 'Ingress'} ${ingNode.name}에서 요청을 전달할 Service를 찾지 못했습니다.`,
        timestamp: ts,
      }
    }
    const targetSvc = reconciled.nodes.find((n) => n.id === outSvcEdge.to)
    const podEdge = targetSvc
      ? reconciled.edges.find((e) => e.kind === 'traffic' && e.from === targetSvc.id)
      : undefined

    if (!targetSvc || !podEdge) {
      return {
        ok: false,
        statusCode: 503,
        host,
        path: '/',
        hops: [host, ingNode.name, targetSvc?.name ?? 'service', '0 Endpoints'],
        detail: `503 Service Unavailable — Service ${targetSvc?.name ?? ''}에 연결된 Ready Pod가 0개입니다.`,
        timestamp: ts,
      }
    }

    const podEdges = reconciled.edges.filter(
      (e) => e.kind === 'traffic' && e.from === targetSvc.id,
    )
    const pickedEdge = podEdges[Math.floor(Math.random() * podEdges.length)] ?? podEdge
    const targetPod = reconciled.nodes.find((n) => n.id === pickedEdge.to)

    return {
      ok: true,
      statusCode: 200,
      host,
      path: '/',
      hops: [host, ingNode.name, targetSvc.name, targetPod?.name ?? 'pod'],
      detail: `200 OK — ${podEdges.length}개 Ready Pod 중 ${targetPod?.name ?? 'pod'}가 응답했습니다.`,
      timestamp: ts,
    }
  }

  if (svcNodes.length > 0) {
    const svc = svcNodes[0]
    const podEdges = reconciled.edges.filter((e) => e.kind === 'traffic' && e.from === svc.id)
    if (podEdges.length === 0) {
      return {
        ok: false,
        statusCode: 503,
        host: `${svc.name}:80`,
        path: '/',
        hops: [svc.name, '0 Endpoints'],
        detail: `503 — Service ${svc.name}에 Ready Pod가 없습니다.`,
        timestamp: ts,
      }
    }
    const targetPod = reconciled.nodes.find((n) => n.id === podEdges[0].to)
    return {
      ok: true,
      statusCode: 200,
      host: `${svc.name}:80`,
      path: '/',
      hops: [svc.name, targetPod?.name ?? 'pod'],
      detail: `200 OK (ClusterIP) — ${targetPod?.name ?? 'pod'} 응답`,
      timestamp: ts,
    }
  }

  const parsedCount = manifests.length
  return {
    ok: false,
    statusCode: 404,
    host: 'prod.localhost',
    path: '/',
    hops: ['No Ingress / Service'],
    detail:
      parsedCount === 0
        ? '클러스터가 비어 있습니다. Ingress, Service, Deployment를 추가해 보세요.'
        : '트래픽을 받을 Ingress 또는 Service가 없습니다.',
    timestamp: ts,
  }
}

export function exportMultiDocumentYaml(manifests: ManagedManifest[]): string {
  return manifests.map((m) => m.yaml.trim()).filter(Boolean).join('\n---\n')
}
