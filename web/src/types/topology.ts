export type ResourceKind =
  | 'git'
  | 'argocd'
  | 'ingress'
  | 'service'
  | 'endpointslice'
  | 'deployment'
  | 'statefulset'
  | 'replicaset'
  | 'pod'
  | 'hpa'
  | 'configmap'
  | 'secret'
  | 'pvc'

export type ResourceHealth =
  | 'synced'
  | 'syncing'
  | 'out-of-sync'
  | 'degraded'
  | 'terminating'

export type ScenarioCategory =
  | 'GitOps'
  | 'Resilience'
  | 'Release'
  | 'Scaling'
  | 'Overlay'
  | 'Live'

export interface ApplicationUpstream {
  service: string
  port: number
  pathPrefix?: string
  replacePrefix?: string
}

export interface ClusterNode {
  id: string
  name: string
  kind: ResourceKind
  apiKind?: string
  namespace: string
  position: [number, number, number]
  health: ResourceHealth
  summary: string
  replicas?: string
  imageTag?: string
  metrics?: string
  upstreams?: ApplicationUpstream[]
  yaml: string
}

export interface ClusterEdge {
  id: string
  from: string
  to: string
  kind: 'gitops' | 'traffic' | 'owns' | 'reference'
  active?: boolean
  label?: string
  weight?: number
  httpMatch?: { host?: string; path: string; exact?: boolean }
}

export interface ScenarioStep {
  id: string
  title: string
  command?: string
  labSection?: 'kubernetes' | 'preview' | 'gitops' | 'image-rollout' | 'config-fault' | 'hpa' | 'canary' | 'web-stack'
  description: string
  gitOpsStatus?: 'Synced' | 'OutOfSync' | 'Progressing' | 'Degraded'
  highlightNote?: string
  requestPaths?: string[]
  nodes: ClusterNode[]
  edges: ClusterEdge[]
  eventLog: string[]
}

export interface Scenario {
  id: string
  title: string
  subtitle: string
  badge: string
  category?: ScenarioCategory
  difficulty?: 'Basic' | 'Intermediate' | 'Advanced'
  steps: ScenarioStep[]
}
