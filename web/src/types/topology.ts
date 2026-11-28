export type ResourceKind =
  | 'git'
  | 'argocd'
  | 'ingress'
  | 'service'
  | 'deployment'
  | 'replicaset'
  | 'pod'
  | 'hpa'
  | 'configmap'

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
  yaml: string
}

export interface ClusterEdge {
  id: string
  from: string
  to: string
  kind: 'gitops' | 'traffic' | 'owns'
  active?: boolean
  label?: string
  weight?: number
}

export interface ScenarioStep {
  id: string
  title: string
  command?: string
  description: string
  gitOpsStatus: 'Synced' | 'OutOfSync' | 'Progressing' | 'Degraded'
  highlightNote?: string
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
