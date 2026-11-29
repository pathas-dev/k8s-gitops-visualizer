import type { ClusterEdge, ClusterNode, ResourceKind } from '../types/topology'

export const DIAGRAM_NODE_WIDTH = 136
export const DIAGRAM_NODE_HEIGHT = 54
const COLUMN_GAP = 24
const ROW_GAP = 40
const PADDING = 12
const TRACK_STEP = 7

const RESOURCE_ROWS: ResourceKind[][] = [
  ['git', 'ingress'],
  ['argocd', 'service'],
  ['hpa', 'deployment', 'statefulset', 'configmap', 'secret', 'pvc'],
  ['replicaset', 'endpointslice'],
  ['pod'],
]

type Span = [start: number, end: number]
type Point = [x: number, y: number]

interface Port {
  x: number
  facingX: number
  gap: number
  belowNode: boolean
}

function reserveTrack(tracks: Span[][], start: number, end: number, clearance: number) {
  const left = Math.min(start, end)
  const right = Math.max(start, end)
  const span: Span = [left, right]
  const free = tracks.findIndex((track) =>
    track.every(([otherLeft, otherRight]) => right + clearance < otherLeft || otherRight + clearance < left),
  )
  if (free !== -1) {
    tracks[free].push(span)
    return free
  }
  tracks.push([span])
  return tracks.length - 1
}

export function layoutTopologyDiagram(nodes: ClusterNode[], edges: ClusterEdge[]) {
  const rows = RESOURCE_ROWS.map((kinds) => kinds.flatMap((kind) => nodes.filter((node) => node.kind === kind)))
    .filter((row) => row.length > 0)
  const rowWidth = (count: number) => count * DIAGRAM_NODE_WIDTH + (count - 1) * COLUMN_GAP
  const contentWidth = rowWidth(Math.max(1, ...rows.map((row) => row.length)))
  const placedNodes = new Map(rows.flatMap((row, rowIndex) =>
    row.map((node, columnIndex) => [
      node.id,
      {
        row: rowIndex,
        x: (contentWidth - rowWidth(row.length)) / 2 + columnIndex * (DIAGRAM_NODE_WIDTH + COLUMN_GAP),
        topPorts: [] as Port[],
        bottomPorts: [] as Port[],
      },
    ] as const),
  ))

  const connections = edges.flatMap((edge) => {
    const source = placedNodes.get(edge.from)
    const target = placedNodes.get(edge.to)
    if (!source || !target) return []
    const from: Port = {
      x: source.x,
      facingX: target.x,
      gap: source.row + (source.row < target.row ? 1 : 0),
      belowNode: source.row < target.row,
    }
    const to: Port = {
      x: target.x,
      facingX: source.x,
      gap: target.row + (target.row < source.row ? 1 : 0),
      belowNode: target.row < source.row,
    }
    const sourcePorts = from.belowNode ? source.bottomPorts : source.topPorts
    const targetPorts = to.belowNode ? target.bottomPorts : target.topPorts
    sourcePorts.push(from)
    targetPorts.push(to)
    return [{ edge, from, to }]
  })

  for (const node of placedNodes.values()) {
    for (const ports of [node.topPorts, node.bottomPorts]) {
      ports.sort((a, b) => a.facingX - b.facingX)
      const step = Math.min(16, (DIAGRAM_NODE_WIDTH - 24) / Math.max(1, ports.length - 1))
      ports.forEach((port, index) => {
        const bias = port.belowNode ? -2 : 2
        port.x += DIAGRAM_NODE_WIDTH / 2 + (index - (ports.length - 1) / 2) * step + bias
      })
    }
  }

  const gaps: Span[][][] = Array.from({ length: rows.length + 1 }, () => [])
  const leftRails: Span[][] = []
  const rightRails: Span[][] = []
  const routed = connections.map(({ edge, from, to }) => {
    if (from.gap === to.gap) {
      const track = reserveTrack(gaps[from.gap], from.x, to.x, 4)
      return { edge, from, to, fromTrack: track, toTrack: track, railX: null }
    }

    // Send edges that skip rows around the cards, with space for each parallel run.
    const left = from.x + to.x < contentWidth
    const rail = reserveTrack(left ? leftRails : rightRails, from.gap, to.gap, 0)
    const offset = TRACK_STEP * (rail + 1)
    const railX = left ? -offset : contentWidth + offset
    const fromTrack = reserveTrack(gaps[from.gap], from.x, railX, 4)
    const toTrack = reserveTrack(gaps[to.gap], to.x, railX, 4)
    return { edge, from, to, fromTrack, toTrack, railX }
  })

  const leftMargin = PADDING + TRACK_STEP * leftRails.length
  const rightMargin = PADDING + TRACK_STEP * rightRails.length
  let height = 0
  const gapBounds = gaps.map((tracks, index) => {
    const outerGap = index === 0 || index === rows.length
    const size = Math.max(outerGap ? PADDING : ROW_GAP, (tracks.length + 1) * TRACK_STEP)
    const top = height
    const bottom = top + size
    height = bottom + (index < rows.length ? DIAGRAM_NODE_HEIGHT : 0)
    return { top, bottom, trackCount: tracks.length }
  })

  const portY = ({ gap, belowNode }: Port) => belowNode ? gapBounds[gap].top : gapBounds[gap].bottom
  const trackY = (gap: number, track: number) => {
    const { top, bottom, trackCount } = gapBounds[gap]
    return (top + bottom - (trackCount - 1) * TRACK_STEP) / 2 + track * TRACK_STEP
  }

  return {
    width: leftMargin + contentWidth + rightMargin,
    height,
    positions: new Map([...placedNodes].map(([id, node]) => [id, {
      x: leftMargin + node.x,
      y: gapBounds[node.row].bottom,
    }])),
    routes: routed.map(({ edge, from, to, fromTrack, toTrack, railX }) => {
      const fromY = trackY(from.gap, fromTrack)
      const toY = trackY(to.gap, toTrack)
      const points: Point[] = [[from.x, portY(from)], [from.x, fromY]]
      if (railX !== null) points.push([railX, fromY], [railX, toY])
      points.push([to.x, toY], [to.x, portY(to)])
      return { edge, points: points.map(([x, y]): Point => [x + leftMargin, y]) }
    }),
  }
}
