import { useState } from 'react'
import {
  Check,
  Copy,
  FileCode2,
  PlusCircle,
  Radio,
  RefreshCw,
  RotateCcw,
  X,
  ZapOff,
} from 'lucide-react'
import { useClusterStore } from '../store/useClusterStore'
import type { ResourceHealth } from '../types/topology'
import { YamlCode } from './YamlCode'

const HEALTH_STYLE: Record<ResourceHealth, { label: string; cls: string }> = {
  synced: {
    label: 'Synced · Healthy',
    cls: 'border-[#2ec28b]/40 bg-[#2ec28b]/12 text-[#2ec28b]',
  },
  syncing: {
    label: 'Syncing',
    cls: 'border-[#49b3f2]/40 bg-[#49b3f2]/12 text-[#49b3f2]',
  },
  'out-of-sync': {
    label: 'OutOfSync (Drift)',
    cls: 'border-[#e8a838]/40 bg-[#e8a838]/12 text-[#e8a838]',
  },
  degraded: {
    label: 'Degraded',
    cls: 'border-[#ea5b65]/40 bg-[#ea5b65]/12 text-[#ea5b65]',
  },
  terminating: {
    label: 'Terminating',
    cls: 'border-[#c46872]/40 bg-[#c46872]/12 text-[#d98790]',
  },
}

function renderEventLine(line: string) {
  const match = line.match(/^(\d{2}:\d{2}:\d{2}|\S+T\S+Z)\s+([^:]+):\s*(.*)$/)
  if (!match) {
    return <span className="text-[var(--ink-secondary)]">{line}</span>
  }
  const [, ts, source, rest] = match
  const sourceColor = source.includes('argocd')
    ? 'text-[#49b3f2]'
    : source.includes('kubelet') || source.includes('endpoints')
      ? 'text-[#2ec28b]'
      : source.includes('hpa') || source.includes('metrics')
        ? 'text-[#e8a838]'
        : 'text-[#c5a880]'

  return (
    <>
      <span className="text-[var(--ink-muted)]">{ts}</span>{' '}
      <span className={`font-medium ${sourceColor}`}>{source}:</span>{' '}
      <span className="text-[var(--ink-secondary)]">{rest}</span>
    </>
  )
}

export function InspectorPanel() {
  const [copied, setCopied] = useState(false)
  const {
    scenarios,
    scenarioId,
    stepIndex,
    selectedNodeId,
    rightOpen,
    sandboxOverride,
    setRightOpen,
    injectPodKill,
    injectScaleDrift,
    triggerSelfHeal,
    resetSandbox,
  } = useClusterStore()

  const activeScenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0]
  const currentStep = activeScenario.steps[stepIndex] ?? activeScenario.steps[0]
  const activeNodes = sandboxOverride?.nodes ?? currentStep.nodes
  const activeEvents = sandboxOverride?.eventLog ?? currentStep.eventLog

  const selectedNode =
    activeNodes.find((n) => n.id === selectedNodeId) ?? activeNodes[0] ?? null

  const canKillPod =
    selectedNode?.kind === 'pod' && selectedNode.health !== 'terminating'
  const canScaleDrift = selectedNode?.kind === 'deployment'
  const showSandboxBar = Boolean(canKillPod || canScaleDrift || sandboxOverride)

  const handleCopyYaml = async () => {
    if (!selectedNode) return
    await navigator.clipboard.writeText(selectedNode.yaml)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <>
      {/* Mobile Drawer Scrim */}
      {rightOpen && (
        <div
          className="fixed inset-0 top-13 z-[26] bg-black/50 lg:hidden"
          onClick={() => setRightOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`rail-surface fixed bottom-0 right-0 top-13 z-[28] flex w-[22rem] flex-col border-l border-[var(--border-hairline)] transition-transform duration-200 ${
          rightOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {selectedNode ? (
          <>
            {/* Resource Header */}
            <div className="border-b border-[var(--border-hairline)] px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono-tech flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    <span>{selectedNode.kind}</span>
                    <span>·</span>
                    <span className="truncate text-[var(--ink-secondary)]">
                      {selectedNode.namespace}
                    </span>
                  </div>
                  <h3 className="font-display mt-0.5 truncate text-sm font-semibold text-[var(--ink-primary)]">
                    {selectedNode.name}
                  </h3>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`font-mono-tech rounded border px-2 py-0.5 text-[10px] font-medium ${
                      HEALTH_STYLE[selectedNode.health].cls
                    }`}
                  >
                    {HEALTH_STYLE[selectedNode.health].label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRightOpen(false)}
                    className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] lg:hidden cursor-pointer"
                    aria-label="인스펙터 닫기"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {selectedNode.summary}
              </p>

              {(selectedNode.replicas || selectedNode.imageTag || selectedNode.metrics) && (
                <div className="font-mono-tech mt-2.5 flex flex-wrap gap-1.5 text-[10.5px]">
                  {selectedNode.replicas && (
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-[#49b3f2]">
                      Replicas: {selectedNode.replicas}
                    </span>
                  )}
                  {selectedNode.imageTag && (
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-[#c5a880]">
                      Tag: {selectedNode.imageTag}
                    </span>
                  )}
                  {selectedNode.metrics && (
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-[#2ec28b]">
                      {selectedNode.metrics}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Interactive Sandbox Controls */}
            {showSandboxBar && (
              <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)]/45 px-4 py-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                    Interactive Sandbox
                  </span>
                  {sandboxOverride && (
                    <span className="font-mono-tech text-[10px] text-[#e8a838]">
                      Modified
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {canKillPod && (
                    <button
                      type="button"
                      onClick={() => injectPodKill(selectedNode.id)}
                      className="flex items-center gap-1.5 rounded border border-[#ea5b65]/40 bg-[#ea5b65]/12 px-2.5 py-1 text-[11px] font-medium text-[#f28b92] transition hover:bg-[#ea5b65]/22 cursor-pointer"
                    >
                      <ZapOff className="h-3 w-3" />
                      <span>Pod 장애 주입</span>
                    </button>
                  )}

                  {canScaleDrift && (
                    <button
                      type="button"
                      onClick={() => injectScaleDrift(selectedNode.id)}
                      className="flex items-center gap-1.5 rounded border border-[#e8a838]/40 bg-[#e8a838]/12 px-2.5 py-1 text-[11px] font-medium text-[#f2c46d] transition hover:bg-[#e8a838]/22 cursor-pointer"
                    >
                      <PlusCircle className="h-3 w-3" />
                      <span>Scale +1 Drift</span>
                    </button>
                  )}

                  {sandboxOverride && (
                    <>
                      <button
                        type="button"
                        onClick={triggerSelfHeal}
                        className="flex items-center gap-1.5 rounded border border-[#2ec28b]/40 bg-[#2ec28b]/12 px-2.5 py-1 text-[11px] font-medium text-[#2ec28b] transition hover:bg-[#2ec28b]/22 cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Argo CD Self-Heal</span>
                      </button>
                      <button
                        type="button"
                        onClick={resetSandbox}
                        className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-1 text-[11px] text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>초기화</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Manifest YAML Well */}
            <div className="flex min-h-0 flex-1 flex-col border-b border-[var(--border-hairline)]">
              <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-2">
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                  <FileCode2 className="h-3.5 w-3.5 text-[#49b3f2]" />
                  <span>Manifest YAML</span>
                </span>
                <button
                  type="button"
                  onClick={handleCopyYaml}
                  className="flex items-center gap-1 rounded px-2 py-0.5 text-[10.5px] text-[var(--ink-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-[#2ec28b]" />
                      <span className="text-[#2ec28b]">복사됨</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>복사</span>
                    </>
                  )}
                </button>
              </div>
              <div className="well-surface flex min-h-0 flex-1 flex-col">
                <YamlCode code={selectedNode.yaml} />
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center px-6 text-center text-xs text-[var(--ink-muted)]">
            3D 토폴로지 캔버스에서 리소스를 클릭하면 상세 YAML과 샌드박스 조작 도구가 표시됩니다.
          </div>
        )}

        {/* Cluster Events Stream Well */}
        <div className="shrink-0">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-2">
            <div className="font-mono-tech flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
              <Radio className="h-3 w-3 text-[#2ec28b]" />
              <span>Cluster Events</span>
            </div>
            <span className="font-mono-tech text-[10px] text-[var(--ink-muted)]">
              {activeEvents.length}
            </span>
          </div>
          <ul className="hud-scroll well-surface font-mono-tech h-32 space-y-1.5 overflow-y-auto px-4 py-2.5 text-[10.5px] leading-snug">
            {activeEvents.map((line, i) => (
              <li key={`${currentStep.id}-ev-${i}`}>{renderEventLine(line)}</li>
            ))}
          </ul>
        </div>
      </aside>
    </>
  )
}
