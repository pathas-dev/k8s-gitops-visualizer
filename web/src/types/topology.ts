export type ResourceKind =
  | 'git'
  | 'argocd'
  | 'ingress'
  | 'service'
  | 'deployment'
  | 'replicaset'
  | 'pod'

export type ResourceHealth =
  | 'synced'
  | 'syncing'
  | 'out-of-sync'
  | 'degraded'
  | 'terminating'

export interface ClusterNode {
  id: string
  name: string
  kind: ResourceKind
  namespace: string
  position: [number, number, number]
  health: ResourceHealth
  summary: string
  replicas?: string
  imageTag?: string
  yaml: string
}

export interface ClusterEdge {
  id: string
  from: string
  to: string
  kind: 'gitops' | 'traffic' | 'owns'
  active?: boolean
  label?: string
}

export interface ScenarioStep {
  id: string
  title: string
  command?: string
  description: string
  gitOpsStatus: 'Synced' | 'OutOfSync' | 'Progressing' | 'Degraded'
  nodes: ClusterNode[]
  edges: ClusterEdge[]
  eventLog: string[]
}

export interface Scenario {
  id: string
  title: string
  subtitle: string
  badge: string
  steps: ScenarioStep[]
}
