import { lazy, Suspense, useEffect, useState, type RefObject } from 'react'
import { useClusterStore, type TopologyView } from '../store/useClusterStore'
import type { ClusterEdge, ClusterNode } from '../types/topology'
import { ClusterDiagram } from './ClusterDiagram'

const ClusterScene = lazy(async () => ({ default: (await import('./ClusterScene')).ClusterScene }))

const TOPOLOGY_VIEWS: Array<{ value: TopologyView; label: string }> = [
  { value: '3d', label: '3D' },
  { value: '2d', label: '2D' },
]

interface ClusterTopologyProps {
  lightTheme: boolean
  nodes: ClusterNode[]
  edges: ClusterEdge[]
  selectedNodeId: string | null
  onSelectNode: (id: string | null) => void
  dockRef: RefObject<HTMLElement | null>
}

export function ClusterTopology({ lightTheme, nodes, edges, selectedNodeId, onSelectNode, dockRef }: ClusterTopologyProps) {
  const { layers, topologyView, setTopologyView, cameraPreset, cameraNonce } = useClusterStore()
  const [dockHeight, setDockHeight] = useState(0)

  useEffect(() => {
    const dock = dockRef.current
    if (!dock) return
    const measureDock = () => setDockHeight(dock.offsetHeight)
    measureDock()
    const observer = new ResizeObserver(measureDock)
    observer.observe(dock)
    return () => observer.disconnect()
  }, [dockRef])

  const graph = { nodes, edges, selectedNodeId, onSelectNode, layers }

  return (
    <>
      <div
        role="group"
        aria-label="토폴로지 보기 전환"
        className="absolute right-4 top-3 z-[11] flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5"
      >
        {TOPOLOGY_VIEWS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={topologyView === value}
            onClick={() => setTopologyView(value)}
            className={`font-mono-tech h-7 rounded-sm px-2.5 text-xs font-medium transition-colors cursor-pointer ${
              topologyView === value
                ? 'bg-[var(--bg-selection)] text-[var(--ink-primary)]'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="absolute inset-x-0 top-0" style={{ bottom: dockHeight + 24 }}>
        {topologyView === '2d' ? (
          <div className="topology-diagram absolute inset-0 pt-12">
            <ClusterDiagram {...graph} />
          </div>
        ) : (
          <Suspense fallback={<p role="status" className="grid h-full place-items-center text-sm text-[var(--ink-secondary)]">3D 보기 불러오는 중</p>}>
            <ClusterScene {...graph} lightTheme={lightTheme} cameraPreset={cameraPreset} cameraNonce={cameraNonce} />
          </Suspense>
        )}
      </div>
    </>
  )
}
