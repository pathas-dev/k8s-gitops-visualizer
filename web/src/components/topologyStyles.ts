import type { ClusterEdge, ResourceHealth, ResourceKind } from '../types/topology'

export const HEALTH_COLOR: Record<ResourceHealth, string> = {
  synced: '#6ca88e',
  syncing: '#7ca4cc',
  'out-of-sync': '#c89f5d',
  degraded: '#c97074',
  terminating: '#a66d74',
}

export const KIND_LABEL: Record<ResourceKind, string> = {
  git: 'GIT',
  argocd: 'ARGO CD',
  ingress: 'INGRESS',
  service: 'SERVICE',
  endpointslice: 'SLICE',
  deployment: 'DEPLOY',
  statefulset: 'STATEFULSET',
  replicaset: 'RS',
  pod: 'POD',
  hpa: 'HPA',
  configmap: 'CONFIG',
  secret: 'SECRET',
  pvc: 'PVC',
}

export const EDGE_COLOR: Record<ClusterEdge['kind'], string> = {
  gitops: '#7ca4cc',
  traffic: '#6ca88e',
  owns: '#b3a188',
  reference: '#a996c1',
}
