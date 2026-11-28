#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

function parseArgs(argv) {
  let namespace = 'demo-prod'
  let out = 'lab/snapshots/live-snapshot.json'

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--namespace' || argv[i] === '-n') {
      namespace = argv[i + 1] ?? namespace
      i += 1
    } else if (argv[i] === '--out' || argv[i] === '-o') {
      out = argv[i + 1] ?? out
      i += 1
    }
  }
  return { namespace, out }
}

function getClusterItems(namespace) {
  const raw = execFileSync(
    'kubectl',
    ['get', 'deploy,rs,po,svc,ing', '-n', namespace, '-o', 'json'],
    { encoding: 'utf8' },
  )
  const parsed = JSON.parse(raw)
  return Array.isArray(parsed.items) ? parsed.items : []
}

function mapHealth(item) {
  const kind = item.kind
  if (kind === 'Pod') {
    if (item.metadata?.deletionTimestamp) return 'terminating'
    const phase = item.status?.phase
    const ready = item.status?.conditions?.some((c) => c.type === 'Ready' && c.status === 'True')
    if (phase === 'Running' && ready) return 'synced'
    if (phase === 'Pending' || phase === 'Running') return 'syncing'
    return 'degraded'
  }
  if (kind === 'Deployment' || kind === 'ReplicaSet') {
    const desired = item.spec?.replicas ?? 0
    const ready = item.status?.readyReplicas ?? 0
    if (desired === ready) return 'synced'
    return ready === 0 ? 'degraded' : 'syncing'
  }
  return 'synced'
}

function cleanManifest(item) {
  const { metadata = {}, spec, status, apiVersion, kind } = item
  return JSON.stringify(
    {
      apiVersion,
      kind,
      metadata: {
        name: metadata.name,
        namespace: metadata.namespace,
        labels: metadata.labels,
      },
      spec,
      status,
    },
    null,
    2,
  )
}

function buildScenario(namespace, items) {
  const nodes = [
    {
      id: 'git-repo',
      name: 'gitops/local',
      kind: 'git',
      namespace: 'git/HEAD',
      position: [-6.0, 0.8, -3.2],
      health: 'synced',
      summary: '로컬 GitOps 매니페스트 기준 상태입니다.',
      yaml: `# snapshot exported from namespace: ${namespace}`,
    },
    {
      id: 'argocd-ctrl',
      name: 'argocd-controller',
      kind: 'argocd',
      namespace: 'argocd',
      position: [-2.2, 0.8, -3.2],
      health: 'synced',
      summary: `실제 로컬 클러스터(${namespace}) 스냅샷과 연동된 컨트롤러 노드입니다.`,
      yaml: `namespace: ${namespace}`,
    },
  ]

  const counts = { Ingress: 0, Service: 0, Deployment: 0, ReplicaSet: 0, Pod: 0 }
  const idByKind = { Ingress: [], Service: [], Deployment: [], ReplicaSet: [], Pod: [] }

  for (const item of items) {
    const k = item.kind
    const name = item.metadata?.name ?? 'unknown'
    const id = `${k.toLowerCase()}-${name}`
    const idx = counts[k] ?? 0
    counts[k] = idx + 1
    if (idByKind[k]) idByKind[k].push(id)

    let position = [0, 0.6, 0]
    let kind = 'pod'
    let replicas

    if (k === 'Ingress') {
      kind = 'ingress'
      position = [-4.6, 0.7, 2.2 + idx * 2.0]
    } else if (k === 'Service') {
      kind = 'service'
      position = [-1.4, 0.6, 2.2 + idx * 2.0]
    } else if (k === 'Deployment') {
      kind = 'deployment'
      position = [1.8, 0.9, -0.4 + idx * 2.2]
      replicas = `${item.status?.readyReplicas ?? 0}/${item.spec?.replicas ?? 0}`
    } else if (k === 'ReplicaSet') {
      kind = 'replicaset'
      position = [4.2, 0.7, -0.4 + idx * 2.0]
      replicas = `${item.status?.readyReplicas ?? 0}/${item.spec?.replicas ?? 0}`
    } else if (k === 'Pod') {
      kind = 'pod'
      const zOffset = (idx - 0.5) * 2.1
      position = [6.4, 0.5, zOffset]
    }

    nodes.push({
      id,
      name,
      kind,
      namespace,
      position,
      health: mapHealth(item),
      replicas,
      imageTag:
        item.spec?.containers?.[0]?.image ??
        item.spec?.template?.spec?.containers?.[0]?.image,
      summary: `실제 클러스터(${namespace})에서 추출된 ${k} 리소스입니다.`,
      yaml: cleanManifest(item),
    })
  }

  const edges = [
    { id: 'e-git-argo', from: 'git-repo', to: 'argocd-ctrl', kind: 'gitops', active: true },
  ]

  for (const depId of idByKind.Deployment) {
    edges.push({ id: `e-argo-${depId}`, from: 'argocd-ctrl', to: depId, kind: 'gitops', active: true })
    for (const rsId of idByKind.ReplicaSet) {
      edges.push({ id: `e-${depId}-${rsId}`, from: depId, to: rsId, kind: 'owns', active: true })
    }
  }
  for (const ingId of idByKind.Ingress) {
    for (const svcId of idByKind.Service) {
      edges.push({ id: `e-${ingId}-${svcId}`, from: ingId, to: svcId, kind: 'traffic', active: true })
    }
  }
  for (const podId of idByKind.Pod) {
    for (const svcId of idByKind.Service) {
      edges.push({ id: `e-${svcId}-${podId}`, from: svcId, to: podId, kind: 'traffic', active: true })
    }
    for (const rsId of idByKind.ReplicaSet) {
      edges.push({ id: `e-${rsId}-${podId}`, from: rsId, to: podId, kind: 'owns', active: true })
    }
  }

  const capturedAt = new Date().toISOString()
  return {
    id: `live-${namespace}`,
    title: `Live Snapshot (${namespace})`,
    subtitle: `로컬 k3d 클러스터에서 추출한 실시간 리소스 (${capturedAt})`,
    badge: 'Live Cluster',
    steps: [
      {
        id: 'snapshot-now',
        title: `${namespace} 네임스페이스 실제 리소스 상태`,
        command: `kubectl get deploy,rs,po,svc,ing -n ${namespace}`,
        description: `총 ${items.length}개의 Kubernetes 리소스를 로컬 클러스터에서 캡처했습니다.`,
        gitOpsStatus: 'Synced',
        nodes,
        edges,
        eventLog: [
          `${capturedAt} snapshot: captured ${items.length} objects from namespace ${namespace}`,
        ],
      },
    ],
  }
}

const { namespace, out } = parseArgs(process.argv.slice(2))
try {
  const items = getClusterItems(namespace)
  const scenario = buildScenario(namespace, items)
  const outPath = resolve(process.cwd(), out)
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(scenario, null, 2), 'utf8')
  console.log(`[OK] 스냅샷 저장 완료: ${outPath} (${items.length} resources)`)
} catch (error) {
  console.error('[ERROR] kubectl 스냅샷 추출에 실패했습니다:', error.message)
  process.exit(1)
}
