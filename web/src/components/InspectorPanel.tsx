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
    cls: 'border-[#6ca88e]/35 bg-[#6ca88e]/10 text-[var(--ink-green-soft)]',
  },
  syncing: {
    label: 'Syncing',
    cls: 'border-[#7ca4cc]/35 bg-[#7ca4cc]/10 text-[var(--ink-blue-soft)]',
  },
  'out-of-sync': {
    label: 'OutOfSync (Drift)',
    cls: 'border-[#c89f5d]/35 bg-[#c89f5d]/10 text-[var(--ink-amber-soft)]',
  },
  degraded: {
    label: 'Degraded',
    cls: 'border-[#c97074]/35 bg-[#c97074]/10 text-[var(--ink-red-soft)]',
  },
  terminating: {
    label: 'Terminating',
    cls: 'border-[#a66d74]/35 bg-[#a66d74]/10 text-[var(--ink-rose)]',
  },
}

function renderEventLine(line: string) {
  const match = line.match(/^(\d{2}:\d{2}:\d{2}|\S+T\S+Z)\s+([^:]+):\s*(.*)$/)
  if (!match) {
    return <span className="text-[var(--ink-secondary)]">{line}</span>
  }
  const [, ts, source, rest] = match
  const sourceColor = source.includes('argocd')
    ? 'text-[var(--ink-blue)]'
    : source.includes('kubelet') || source.includes('endpoints')
      ? 'text-[var(--ink-green)]'
      : source.includes('hpa') || source.includes('metrics')
        ? 'text-[var(--ink-amber)]'
        : 'text-[var(--ink-sand)]'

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
    selectNode,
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
  const activeEdges = sandboxOverride?.edges ?? currentStep.edges

  const selectedNode =
    activeNodes.find((n) => n.id === selectedNodeId) ?? activeNodes[0] ?? null
  const snapshotLabels = activeScenario.category === 'Live' && currentStep.gitOpsStatus === undefined

  const canKillPod =
    selectedNode?.kind === 'pod' && selectedNode.health !== 'terminating'
  const canScaleDrift = selectedNode?.kind === 'deployment'
  const showSandboxBar = Boolean(canKillPod || canScaleDrift || sandboxOverride)
  const hasArgo = activeNodes.some((n) => n.kind === 'argocd')
  const references = selectedNode ? activeEdges.flatMap((edge) => {
    if (edge.kind !== 'reference' || (edge.from !== selectedNode.id && edge.to !== selectedNode.id)) return []
    const peer = activeNodes.find((node) => node.id === (edge.from === selectedNode.id ? edge.to : edge.from))
    return peer ? [{ edge, peer }] : []
  }) : []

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
          className="fixed inset-0 top-[var(--app-header-height)] z-[26] bg-black/50 xl:hidden"
          onClick={() => setRightOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="right-topology-panel"
        inert={!rightOpen}
        className={`rail-surface fixed bottom-0 right-0 top-[var(--app-header-height)] z-[28] flex w-[min(100%,22rem)] flex-col border-l border-[var(--border-hairline)] transition-transform duration-200 ${
          rightOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {selectedNode ? (
          <>
            {/* Resource Header */}
            <div className="border-b border-[var(--border-hairline)] px-4 py-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono-tech flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    <span>{selectedNode.apiKind ?? selectedNode.kind}</span>
                    <span>·</span>
                    <span className="truncate text-[var(--ink-secondary)]">
                      {selectedNode.namespace}
                    </span>
                  </div>
                  <h3 className="font-display mt-0.5 truncate text-[15px] font-semibold text-[var(--ink-primary)]">
                    {selectedNode.name}
                  </h3>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span
                    className={`font-mono-tech rounded border px-2 py-0.5 text-[11px] font-medium ${
                      HEALTH_STYLE[selectedNode.health].cls
                    }`}
                  >
                    {snapshotLabels && selectedNode.health === 'synced'
                      ? '정상'
                      : snapshotLabels && selectedNode.health === 'syncing'
                        ? '준비 중'
                        : HEALTH_STYLE[selectedNode.health].label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRightOpen(false)}
                    data-close-drawer
                    className="grid size-8 cursor-pointer place-items-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] xl:hidden"
                    aria-label="인스펙터 닫기"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                {selectedNode.summary}
              </p>

              {(selectedNode.replicas || selectedNode.imageTag || selectedNode.metrics) && (
                <div className="font-mono-tech mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                  {selectedNode.replicas && (
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-[var(--ink-blue-soft)]">
                      Replicas: {selectedNode.replicas}
                    </span>
                  )}
                  {selectedNode.imageTag && (
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-[var(--ink-sand-soft)]">
                      Tag: {selectedNode.imageTag}
                    </span>
                  )}
                  {selectedNode.metrics && (
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-[var(--ink-green-soft)]">
                      {selectedNode.metrics}
                    </span>
                  )}
                </div>
              )}
              {references.length > 0 && (
                <ul aria-label="참조 리소스" className="hud-scroll mt-2.5 max-h-20 space-y-1 overflow-y-auto">
                  {references.map(({ edge, peer }) => (
                    <li key={edge.id}>
                      <button type="button" onClick={() => selectNode(peer.id)} className="font-mono-tech flex max-w-full cursor-pointer items-center gap-2 text-[11px] text-[var(--ink-primary)] hover:underline">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a996c1]" />
                        <span className="truncate">{peer.name}</span>
                        <span className="text-[var(--ink-muted)]">{edge.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Interactive Sandbox Controls */}
            {showSandboxBar && (
              <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)]/45 px-4 py-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                    Interactive Sandbox
                  </span>
                  {sandboxOverride && (
                    <span className="font-mono-tech text-[11px] text-[var(--ink-amber-soft)]">
                      Modified
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {canKillPod && (
                    <button
                      type="button"
                      onClick={() => injectPodKill(selectedNode.id)}
                      className="flex items-center gap-1.5 rounded border border-[#c97074]/40 bg-[#c97074]/12 px-2.5 py-1 text-xs font-medium text-[var(--ink-red-soft)] transition hover:bg-[#c97074]/22 cursor-pointer"
                    >
                      <ZapOff className="h-3.5 w-3.5" />
                      <span>Pod 장애 주입</span>
                    </button>
                  )}

                  {canScaleDrift && (
                    <button
                      type="button"
                      onClick={() => injectScaleDrift(selectedNode.id)}
                      className="flex items-center gap-1.5 rounded border border-[#c89f5d]/40 bg-[#c89f5d]/12 px-2.5 py-1 text-xs font-medium text-[var(--ink-amber-soft)] transition hover:bg-[#c89f5d]/22 cursor-pointer"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      <span>Scale +1 Drift</span>
                    </button>
                  )}

                  {sandboxOverride && (
                    <>
                      {hasArgo && sandboxOverride.gitOpsStatus === 'OutOfSync' && <button
                        type="button"
                        onClick={triggerSelfHeal}
                        title="샌드박스의 복제본 변경을 재생 단계의 기준 상태로 되돌립니다"
                        className="flex items-center gap-1.5 rounded border border-[#6ca88e]/40 bg-[#6ca88e]/12 px-2.5 py-1 text-xs font-medium text-[var(--ink-green-soft)] transition hover:bg-[#6ca88e]/22 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Argo CD Self-Heal</span>
                      </button>}
                      <button
                        type="button"
                        onClick={resetSandbox}
                        className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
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
                <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                  <FileCode2 className="h-3.5 w-3.5 text-[var(--ink-blue)]" />
                  <span>Manifest YAML</span>
                </span>
                <button
                  type="button"
                  onClick={handleCopyYaml}
                  className="flex items-center gap-1 rounded px-2 py-0.5 text-xs text-[var(--ink-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--ink-green)]" />
                      <span className="text-[var(--ink-green-soft)]">복사됨</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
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
          <div className="flex flex-1 items-center justify-center px-6 text-center text-[13px] leading-relaxed text-[var(--ink-muted)]">
            <button type="button" onClick={() => setRightOpen(false)} data-close-drawer aria-label="인스펙터 닫기"
              className="absolute top-2 right-2 grid size-8 cursor-pointer place-items-center hover:text-[var(--ink-primary)] xl:hidden">
              <X className="size-4" />
            </button>
            토폴로지에서 리소스를 선택하면 상세 YAML과 실험 도구가 표시됩니다.
          </div>
        )}

        {/* Cluster Events Stream Well */}
        <div className="shrink-0">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-2">
            <div className="font-mono-tech flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              <Radio className="h-3.5 w-3.5 text-[var(--ink-green)]" />
              <span>Cluster Events</span>
            </div>
            <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
              {activeEvents.length}
            </span>
          </div>
          <ul className="hud-scroll well-surface font-mono-tech h-32 space-y-1.5 overflow-y-auto px-4 py-2.5 text-[11.5px] leading-relaxed">
            {activeEvents.map((line, i) => (
              <li key={`${currentStep.id}-ev-${i}`}>{renderEventLine(line)}</li>
            ))}
          </ul>
        </div>
      </aside>
    </>
  )
}
