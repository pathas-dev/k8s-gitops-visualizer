import { useState } from 'react'
import { Check, Copy, FileCode2, Radio } from 'lucide-react'
import { useClusterStore } from '../store/useClusterStore'
import type { ResourceHealth } from '../types/topology'

const HEALTH_STYLE: Record<ResourceHealth, { label: string; cls: string }> = {
  synced: { label: 'Synced · Healthy', cls: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' },
  syncing: { label: 'Syncing', cls: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300' },
  'out-of-sync': { label: 'OutOfSync (Drift)', cls: 'border-amber-500/40 bg-amber-500/15 text-amber-300' },
  degraded: { label: 'Degraded', cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300' },
  terminating: { label: 'Terminating', cls: 'border-rose-500/40 bg-rose-500/15 text-rose-300' },
}

export function InspectorPanel() {
  const [copied, setCopied] = useState(false)
  const { scenarios, scenarioId, stepIndex, selectedNodeId } = useClusterStore()

  const activeScenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0]
  const currentStep = activeScenario.steps[stepIndex] ?? activeScenario.steps[0]
  const selectedNode =
    currentStep.nodes.find((n) => n.id === selectedNodeId) ?? currentStep.nodes[0] ?? null

  const handleCopyYaml = async () => {
    if (!selectedNode) return
    await navigator.clipboard.writeText(selectedNode.yaml)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <aside className="pointer-events-auto fixed bottom-4 right-4 top-22 z-20 hidden w-[21.5rem] flex-col gap-3 overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-950/80 p-3.5 backdrop-blur-xl shadow-2xl lg:flex">
      {selectedNode ? (
        <>
          <div className="flex items-start justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span>{selectedNode.kind}</span>
                <span>·</span>
                <span className="truncate font-mono text-slate-300">{selectedNode.namespace}</span>
              </div>
              <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-100">
                {selectedNode.name}
              </h3>
            </div>
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                HEALTH_STYLE[selectedNode.health].cls
              }`}
            >
              {HEALTH_STYLE[selectedNode.health].label}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-slate-300">{selectedNode.summary}</p>

          {(selectedNode.replicas || selectedNode.imageTag) && (
            <div className="flex flex-wrap gap-2 text-[11px]">
              {selectedNode.replicas && (
                <span className="rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 font-mono text-cyan-300">
                  Replicas: {selectedNode.replicas}
                </span>
              )}
              {selectedNode.imageTag && (
                <span className="rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 font-mono text-indigo-300">
                  Tag: {selectedNode.imageTag}
                </span>
              )}
            </div>
          )}

          <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800/90 bg-slate-900/70">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-1.5">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                <FileCode2 className="h-3.5 w-3.5 text-cyan-400" />
                Manifest YAML
              </span>
              <button
                type="button"
                onClick={handleCopyYaml}
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-400 transition hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span>복사됨</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>복사</span>
                  </>
                )}
              </button>
            </div>
            <pre className="hud-scroll min-h-0 flex-1 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-slate-300">
              <code>{selectedNode.yaml}</code>
            </pre>
          </div>
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center text-xs text-slate-500">
          3D 캔버스에서 리소스를 선택하세요.
        </div>
      )}

      {/* Event log */}
      <div className="shrink-0 rounded-xl border border-slate-800/90 bg-slate-900/70 p-2.5">
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          <Radio className="h-3 w-3 text-emerald-400" />
          Cluster Events
        </div>
        <ul className="hud-scroll max-h-24 space-y-1 overflow-y-auto font-mono text-[10px] leading-snug text-slate-300">
          {currentStep.eventLog.map((line, i) => (
            <li key={`${currentStep.id}-ev-${i}`} className="text-slate-300/90">
              {line}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}
