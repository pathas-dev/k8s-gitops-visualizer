import { useId, useMemo } from 'react'
import {
  Box,
  Database,
  DoorOpen,
  Gauge,
  GitBranch,
  HardDrive,
  KeyRound,
  Layers,
  ListTree,
  Network,
  RefreshCw,
  Route,
  Server,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'
import { DIAGRAM_NODE_HEIGHT, DIAGRAM_NODE_WIDTH, layoutTopologyDiagram } from '../engine/topologyDiagramLayout'
import type { SceneLayers } from '../store/useClusterStore'
import type { ClusterEdge, ClusterNode, ResourceKind } from '../types/topology'
import { EDGE_COLOR, HEALTH_COLOR, KIND_LABEL } from './topologyStyles'

const RESOURCE_ICON: Record<ResourceKind, LucideIcon> = {
  git: GitBranch,
  argocd: RefreshCw,
  ingress: DoorOpen,
  service: Network,
  endpointslice: ListTree,
  deployment: Server,
  statefulset: Database,
  replicaset: Layers,
  pod: Box,
  hpa: Gauge,
  configmap: SlidersHorizontal,
  secret: KeyRound,
  pvc: HardDrive,
}

interface ClusterDiagramProps {
  nodes: ClusterNode[]
  edges: ClusterEdge[]
  selectedNodeId: string | null
  layers: SceneLayers
  onSelectNode: (id: string | null) => void
}

export function ClusterDiagram({ nodes, edges, selectedNodeId, layers, onSelectNode }: ClusterDiagramProps) {
  const markerId = useId()
  const { width, height, positions, routes } = useMemo(() => layoutTopologyDiagram(nodes, edges), [nodes, edges])
  const isFocused = (edge: ClusterEdge) => selectedNodeId === edge.from || selectedNodeId === edge.to
  const visibleRoutes = routes.filter(({ edge }) => layers[edge.kind])
    .sort((a, b) => Number(isFocused(a.edge)) - Number(isFocused(b.edge)))
  const focusDenseGraph = nodes.length >= 16 && visibleRoutes.some(({ edge }) => isFocused(edge))

  return (
    <div
      role="region"
      aria-label="2D 클러스터 토폴로지"
      className="hud-scroll h-full overflow-auto [scrollbar-gutter:stable_both-edges]"
      onClick={() => onSelectNode(null)}
    >
      <div className="grid min-h-full w-max min-w-full place-items-center">
        <div className="relative" style={{ width, height }}>
          <svg aria-hidden="true" width={width} height={height} className="absolute inset-0 overflow-visible">
            <defs>
              {Object.entries(EDGE_COLOR).map(([kind, color]) => (
                <marker
                  key={kind}
                  id={`${markerId}-${kind}`}
                  viewBox="0 0 8 8"
                  refX="8"
                  refY="4"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto"
                >
                  <path d="M 0 0 L 8 4 L 0 8 Z" fill={color} />
                </marker>
              ))}
            </defs>
            {visibleRoutes.map(({ edge, points }) => {
              const focused = isFocused(edge)
              const line = points.map(([x, y]) => `${x},${y}`).join(' ')
              const dashed = !edge.active || edge.kind === 'reference'
              return (
                <g
                  key={edge.id}
                  fill="none"
                  opacity={focusDenseGraph && !focused ? 0.45 : undefined}
                  strokeLinejoin="round"
                  strokeDasharray={dashed ? '4 4' : undefined}
                >
                  <polyline points={line} stroke="var(--bg-void)" strokeWidth={5} pointerEvents="none" />
                  <polyline
                    points={line}
                    stroke={EDGE_COLOR[edge.kind]}
                    strokeWidth={focused ? 2.25 : 1.5}
                    opacity={edge.active ? (focused ? 1 : 0.8) : 0.55}
                    markerEnd={`url(#${markerId}-${edge.kind})`}
                  >
                    <title>{edge.label ?? edge.kind}</title>
                  </polyline>
                </g>
              )
            })}
          </svg>
          {nodes.map((node) => {
            const position = positions.get(node.id)
            if (!position) return null
            const selected = node.id === selectedNodeId
            const isHttpRoute = node.apiKind === 'HTTPRoute'
            const kind = isHttpRoute ? 'HTTPRoute' : KIND_LABEL[node.kind]
            const Icon = isHttpRoute ? Route : RESOURCE_ICON[node.kind]
            const details = `${node.name} · ${kind} · ${node.health}`
            return (
              <button
                key={node.id}
                type="button"
                aria-label={details}
                aria-pressed={selected}
                title={[details, node.namespace, node.replicas ?? node.metrics].filter(Boolean).join(' · ')}
                onClick={(event) => {
                  event.stopPropagation()
                  onSelectNode(node.id)
                }}
                style={{ left: position.x, top: position.y, width: DIAGRAM_NODE_WIDTH, height: DIAGRAM_NODE_HEIGHT }}
                className={`absolute flex cursor-pointer flex-col justify-center gap-0.5 rounded-md border px-2 text-left transition-colors ${
                  selected
                    ? 'border-[var(--accent-signal)] bg-[var(--bg-label-active)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-label)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated-hover)]'
                }`}
              >
                <span className="flex w-full items-center gap-1.5 text-[var(--ink-secondary)]">
                  <Icon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.6} />
                  <span className="font-mono-tech grow truncate text-[10px] font-medium">
                    {kind}{layers.labels && node.replicas ? ` · ${node.replicas}` : ''}
                  </span>
                  <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: HEALTH_COLOR[node.health] }} />
                </span>
                {layers.labels && (
                  <span className="line-clamp-2 text-xs font-semibold leading-tight text-[var(--ink-primary)] [overflow-wrap:anywhere]">
                    {node.name}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
