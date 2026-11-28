import type { ClusterEdge, ClusterNode } from '../types/topology'

export interface CurlTraceResult {
  ok: boolean
  statusCode: number
  host: string
  path: string
  hops: string[]
  nodeIds: Array<string | undefined>
  detail: string
  timestamp: string
}

function matchesIngress(edge: ClusterEdge, host: string, path: string) {
  const match = edge.httpMatch
  if (!match) return true
  if (match.host && match.host !== host) return false
  if (match.exact) return path === match.path
  const prefix = match.path.replace(/\/$/, '')
  return path === prefix || path.startsWith(`${prefix}/`)
}

export function traceHttpRequest(
  nodes: ClusterNode[],
  edges: ClusterEdge[],
  path = '/',
): CurlTraceResult {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const trafficFrom = (id: string) => edges.filter((edge) => edge.kind === 'traffic' && edge.from === id)
  const ingress = nodes.find((node) => node.kind === 'ingress')
  let service: ClusterNode | undefined = ingress ? undefined : nodes.find((node) => node.kind === 'service')
  const host = ingress?.metrics ?? (service ? `${service.name}:80` : 'prod.localhost')
  const hops: string[] = []
  const nodeIds: Array<string | undefined> = []
  const addHop = (name: string, id?: string) => {
    hops.push(name)
    nodeIds.push(id)
  }
  const finish = (statusCode: number, detail: string) => ({
    ok: statusCode === 200, statusCode, host, path, hops, nodeIds, detail,
    timestamp: new Date().toTimeString().slice(0, 8),
  })
  let upstreamPath = path.split('?')[0] || '/'
  let failureCode = 503

  if (ingress) {
    addHop(host)
    addHop(ingress.name, ingress.id)
    const candidates = trafficFrom(ingress.id)
    if (ingress.apiKind === 'HTTPRoute') {
      let pick = Math.random() * candidates.reduce((total, edge) => total + (edge.weight ?? 1), 0)
      const backend = candidates.find((edge) => {
        pick -= edge.weight ?? 1
        return pick < 0
      })
      service = backend ? byId.get(backend.to) : undefined
    } else {
      const backend = candidates.filter((edge) => matchesIngress(edge, host, upstreamPath))
        .sort((a, b) => (b.httpMatch?.path.length ?? 0) - (a.httpMatch?.path.length ?? 0)
          || Number(Boolean(b.httpMatch?.exact)) - Number(Boolean(a.httpMatch?.exact)))[0]
      service = backend ? byId.get(backend.to) : undefined
    }
    if (!service) {
      const unmatched = ingress.apiKind !== 'HTTPRoute' && candidates.length > 0
      return finish(unmatched ? 404 : 503, unmatched
        ? `${host}${path}에 매칭되는 Ingress 경로가 없습니다.`
        : `${ingress.apiKind ?? 'Ingress'} ${ingress.name}에서 요청을 전달할 Service를 찾지 못했습니다.`)
    }
  }
  if (!service) return finish(404, '트래픽을 받을 Ingress 또는 Service가 없습니다.')

  const visited = new Set<string>()
  while (service) {
    const serviceId: string = service.id
    if (visited.has(serviceId)) return finish(502, '업스트림 경로가 같은 Service를 다시 가리킵니다.')
    visited.add(serviceId)
    addHop(service.name, serviceId)

    const slices = edges.flatMap((edge) => {
      if (edge.from !== serviceId || edge.kind !== 'reference') return []
      const target = byId.get(edge.to)
      return target?.kind === 'endpointslice' ? [target] : []
    })
    const candidates = slices.length
      ? slices.flatMap((slice) => edges.filter((edge) => edge.from === slice.id && edge.kind === 'reference').map((edge) => ({ edge, slice })))
      : trafficFrom(serviceId).map((edge) => ({ edge, slice: undefined }))
    const readyPods = candidates.flatMap(({ edge, slice }) => {
      const pod = byId.get(edge.to)
      return edge.active !== false && pod?.kind === 'pod' ? [{ pod, slice }] : []
    })
    const picked = readyPods[Math.floor(Math.random() * readyPods.length)]
    const slice = picked?.slice ?? slices[0]
    if (slice) addHop(slice.name, slice.id)
    if (!picked) {
      const cause = slice ? `EndpointSlice ${slice.name}에 Ready 엔드포인트가 없습니다.` : 'Ready 엔드포인트가 없습니다.'
      const backend = candidates.map(({ edge }) => byId.get(edge.to)).find((node) =>
        node?.health === 'degraded' && node.upstreams?.some(({ pathPrefix }) => !pathPrefix),
      )
      return finish(failureCode, [`Service ${service.name} · ${cause}`, backend?.summary].filter(Boolean).join(' '))
    }

    const { pod } = picked
    addHop(pod.name, pod.id)
    const routes = pod.upstreams ?? []
    const upstream = routes.filter((route) => !route.pathPrefix || upstreamPath.startsWith(route.pathPrefix))
      .sort((a, b) => (b.pathPrefix?.length ?? 0) - (a.pathPrefix?.length ?? 0))[0]
    if (!upstream) return finish(200, `${pod.name} 응답 · ${readyPods.length}개 Ready 엔드포인트`)

    if (upstream.replacePrefix !== undefined && upstream.pathPrefix) {
      const rewrittenPath = upstream.replacePrefix + upstreamPath.slice(upstream.pathPrefix.length)
      if (rewrittenPath !== upstreamPath) addHop(`${upstreamPath} → ${rewrittenPath}`)
      upstreamPath = rewrittenPath
    }
    failureCode = upstream.pathPrefix ? 502 : 503
    if (!upstream.pathPrefix) addHop(`PostgreSQL :${upstream.port}`)
    const next: ClusterNode | undefined = nodes.find((node) => node.kind === 'service' && node.namespace === pod.namespace && node.name === upstream.service)
    if (!next) return finish(failureCode, `업스트림 Service ${upstream.service}:${upstream.port}를 찾을 수 없습니다.`)
    service = next
  }

  return finish(503, '연결할 Service가 없습니다.')
}
