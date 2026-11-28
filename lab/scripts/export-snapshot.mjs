#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const RESOURCE_TYPES = 'deploy,sts,rs,po,svc,ing,configmap,pvc'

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

function getItems(types, namespace) {
  const raw = execFileSync(
    'kubectl',
    ['get', types, '-n', namespace, '-o', 'json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const parsed = JSON.parse(raw)
  return Array.isArray(parsed.items) ? parsed.items : []
}

function getClusterItems(namespace) {
  const items = getItems(RESOURCE_TYPES, namespace)
  const types = [RESOURCE_TYPES]
  for (const type of ['endpointslices', 'secret']) {
    try {
      items.push(...getItems(type, namespace))
      types.push(type)
    } catch (error) {
      if (!error.stderr?.includes('(Forbidden)') && !error.stderr?.includes("doesn't have a resource type")) throw error
      console.warn(`[INFO] ${type} 목록에 접근할 수 없어 조회 가능한 리소스를 내보냅니다.`)
    }
  }
  return { items, types: types.join(',') }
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
  if (kind === 'Deployment' || kind === 'ReplicaSet' || kind === 'StatefulSet') {
    const desired = item.spec?.replicas ?? 0
    const ready = item.status?.readyReplicas ?? 0
    if (desired === ready) return 'synced'
    return ready === 0 ? 'degraded' : 'syncing'
  }
  if (kind === 'PersistentVolumeClaim') {
    if (item.status?.phase === 'Lost') return 'degraded'
    if (item.status?.phase !== 'Bound') return 'syncing'
  }
  if (kind === 'EndpointSlice' && !item.endpoints?.some((endpoint) => endpoint.conditions?.ready !== false)) {
    return 'degraded'
  }
  return 'synced'
}

function cleanManifest(item) {
  const { metadata = {}, spec, status, apiVersion, kind, type } = item
  return JSON.stringify(
    {
      apiVersion,
      kind,
      metadata: {
        name: metadata.name,
        namespace: metadata.namespace,
        labels: metadata.labels,
        ownerReferences: metadata.ownerReferences,
      },
      type,
      data: kind === 'ConfigMap' ? item.data : undefined,
      binaryData: kind === 'ConfigMap' ? item.binaryData : undefined,
      addressType: item.addressType,
      endpoints: item.endpoints,
      ports: item.ports,
      spec,
      status,
    },
    null,
    2,
  )
}

const snapshotKind = {
  Ingress: 'ingress', Service: 'service', Deployment: 'deployment', StatefulSet: 'statefulset',
  ReplicaSet: 'replicaset', Pod: 'pod', ConfigMap: 'configmap', Secret: 'secret', PersistentVolumeClaim: 'pvc',
  EndpointSlice: 'endpointslice',
}

function resourceId(kind, name) {
  return `${kind.toLowerCase()}-${name}`
}

function podReferences(spec) {
  const refs = []
  for (const container of [...(spec?.initContainers ?? []), ...(spec?.containers ?? [])]) {
    for (const ref of container.envFrom ?? []) {
      refs.push(['ConfigMap', ref.configMapRef?.name, 'envFrom'], ['Secret', ref.secretRef?.name, 'envFrom'])
    }
    for (const { valueFrom } of container.env ?? []) {
      refs.push(['ConfigMap', valueFrom?.configMapKeyRef?.name, 'env'], ['Secret', valueFrom?.secretKeyRef?.name, 'env'])
    }
  }
  for (const volume of spec?.volumes ?? []) {
    refs.push(
      ['PersistentVolumeClaim', volume.persistentVolumeClaim?.claimName, 'Volume'],
      ['ConfigMap', volume.configMap?.name, 'Volume'],
      ['Secret', volume.secret?.secretName, 'Volume'],
    )
  }
  return refs.filter(([, name]) => Boolean(name))
}

function buildScenario(namespace, items, types) {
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

  const counts = {}
  const positions = {
    Ingress: [-4.6, 0.7, 2.2], Service: [-1.4, 0.6, 2.2], Deployment: [1.8, 0.9, -0.4],
    StatefulSet: [1.8, 0.9, -2.8], ReplicaSet: [4.2, 0.7, -0.4], Pod: [6.4, 0.5, -1.05],
    ConfigMap: [1.6, 0.6, -5.6], Secret: [4.0, 0.6, -5.6], PersistentVolumeClaim: [6.4, 0.6, -5.6],
    EndpointSlice: [0.05, 0.4, 3.4],
  }

  for (const item of items) {
    const k = item.kind
    const kind = snapshotKind[k]
    if (!kind) continue
    const name = item.metadata?.name ?? 'unknown'
    const id = resourceId(k, name)
    const idx = counts[k] ?? 0
    counts[k] = idx + 1
    const [x, y, z] = positions[k]
    const supporting = k === 'Secret' || k === 'ConfigMap' || k === 'PersistentVolumeClaim' || k === 'StatefulSet'

    nodes.push({
      id,
      name,
      kind,
      apiKind: k,
      namespace,
      position: [x, y, z + idx * (supporting ? -2.1 : 2.1)],
      health: mapHealth(item),
      replicas: item.spec?.replicas === undefined ? undefined : `${item.status?.readyReplicas ?? 0}/${item.spec.replicas}`,
      metrics: k === 'PersistentVolumeClaim' ? item.status?.phase : k === 'EndpointSlice'
        ? `${item.endpoints?.filter((endpoint) => endpoint.conditions?.ready !== false).length ?? 0}/${item.endpoints?.length ?? 0} Ready`
        : undefined,
      imageTag:
        item.spec?.containers?.[0]?.image ??
        item.spec?.template?.spec?.containers?.[0]?.image,
      summary: k === 'Secret'
        ? 'Secret의 이름과 유형을 캡처했습니다. 자격 증명 값은 내보내기에서 제외했습니다.'
        : `실제 클러스터(${namespace})에서 추출된 ${k} 리소스입니다.`,
      yaml: cleanManifest(item),
    })
  }

  const nodesById = new Map(nodes.map((node) => [node.id, node]))
  const edges = new Map()
  const connect = (from, to, kind, active = true, label) => {
    if (!nodesById.has(from) || !nodesById.has(to)) return
    const id = `e-${kind}-${from}-${to}-${label ?? ''}`
    edges.set(id, { id, from, to, kind, active, label })
  }
  connect('git-repo', 'argocd-ctrl', 'gitops')

  const pods = items.filter((item) => item.kind === 'Pod')
  const hasSlices = types.split(',').includes('endpointslices')
  for (const item of items) {
    const id = resourceId(item.kind, item.metadata?.name)
    for (const owner of item.metadata?.ownerReferences ?? []) {
      if (owner.controller) connect(resourceId(owner.kind, owner.name), id, 'owns')
    }
    if (item.kind === 'Deployment' || item.kind === 'StatefulSet') {
      connect('argocd-ctrl', id, 'gitops')
    }
    if (item.kind === 'StatefulSet') {
      connect(id, resourceId('Service', item.spec?.serviceName), 'reference', true, 'serviceName')
    }
    if (item.kind === 'Ingress') {
      const paths = (item.spec?.rules ?? []).flatMap((rule) => rule.http?.paths ?? [])
      for (const backend of [item.spec?.defaultBackend, ...paths.map((path) => path.backend)]) {
        if (backend?.service?.name) connect(id, resourceId('Service', backend.service.name), 'traffic')
      }
    }
    if (item.kind === 'EndpointSlice') {
      const serviceName = item.metadata?.labels?.['kubernetes.io/service-name']
      if (!serviceName) continue
      const serviceId = resourceId('Service', serviceName)
      connect(serviceId, id, 'reference', true, 'EndpointSlice')
      for (const endpoint of item.endpoints ?? []) {
        const target = endpoint.targetRef
        if (target?.kind !== 'Pod' || (target.namespace && target.namespace !== namespace)) continue
        const podId = resourceId('Pod', target.name)
        const ready = endpoint.conditions?.ready !== false
        const label = endpoint.conditions?.terminating ? 'Terminating' : ready ? 'Ready' : 'NotReady'
        connect(id, podId, 'reference', ready, label)
        if (ready) connect(serviceId, podId, 'traffic')
      }
    }
    if (item.kind === 'Service' && !hasSlices) {
      const selector = Object.entries(item.spec?.selector ?? {})
      if (!selector.length) continue
      for (const pod of pods) {
        if (!selector.every(([key, value]) => pod.metadata?.labels?.[key] === value)) continue
        const active = !pod.metadata?.deletionTimestamp && (item.spec.publishNotReadyAddresses || mapHealth(pod) === 'synced')
        connect(id, resourceId('Pod', pod.metadata.name), 'traffic', active)
      }
    }
    if (item.kind === 'Pod') {
      for (const [kind, name, label] of podReferences(item.spec)) {
        const target = resourceId(kind, name)
        connect(id, target, 'reference', nodesById.get(target)?.health === 'synced', label)
      }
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
        command: `kubectl get ${types} -n ${namespace}`,
        description: `총 ${items.length}개의 Kubernetes 리소스를 로컬 클러스터에서 캡처했습니다.`,
        gitOpsStatus: 'Synced',
        nodes,
        edges: [...edges.values()],
        eventLog: [
          `${capturedAt} snapshot: captured ${items.length} objects from namespace ${namespace}`,
        ],
      },
    ],
  }
}

const { namespace, out } = parseArgs(process.argv.slice(2))
try {
  const { items, types } = getClusterItems(namespace)
  const scenario = buildScenario(namespace, items, types)
  const outPath = resolve(process.cwd(), out)
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(scenario, null, 2), 'utf8')
  console.log(`[OK] 스냅샷 저장 완료: ${outPath} (${items.length} resources)`)
} catch (error) {
  console.error('[ERROR] kubectl 스냅샷 추출에 실패했습니다:', error.message)
  process.exit(1)
}
