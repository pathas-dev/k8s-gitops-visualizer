import { useMemo, useRef, type ChangeEvent } from 'react'
import {
  BookOpen,
  Box,
  GitBranch,
  HelpCircle,
  PanelLeft,
  PanelRight,
  PlayCircle,
  Sliders,
  Upload,
  X,
} from 'lucide-react'
import { reconcileCluster } from '../engine/k8sReconciler'
import {
  useClusterStore,
  type CameraPreset,
  type SceneLayers,
} from '../store/useClusterStore'
import { useSimulationStore } from '../store/useSimulationStore'
import type { Scenario } from '../types/topology'

const GITOPS_STATUS_STYLE: Record<
  string,
  { dot: string; text: string; border: string; bg: string }
> = {
  Synced: {
    dot: 'bg-[#6ca88e]',
    text: 'text-[#a8d0be]',
    border: 'border-[#6ca88e]/35',
    bg: 'bg-[#6ca88e]/10',
  },
  Progressing: {
    dot: 'bg-[#7ca4cc]',
    text: 'text-[#b8cfe6]',
    border: 'border-[#7ca4cc]/35',
    bg: 'bg-[#7ca4cc]/10',
  },
  OutOfSync: {
    dot: 'bg-[#c89f5d]',
    text: 'text-[#dfc292]',
    border: 'border-[#c89f5d]/35',
    bg: 'bg-[#c89f5d]/10',
  },
  Degraded: {
    dot: 'bg-[#c97074]',
    text: 'text-[#dfa5a8]',
    border: 'border-[#c97074]/35',
    bg: 'bg-[#c97074]/10',
  },
}

const LAYER_OPTIONS: Array<{ key: keyof SceneLayers; label: string; swatch?: string }> = [
  { key: 'gitops', label: 'GitOps', swatch: '#7ca4cc' },
  { key: 'traffic', label: 'Traffic', swatch: '#6ca88e' },
  { key: 'owns', label: 'Owns', swatch: '#b3a188' },
  { key: 'labels', label: 'Labels' },
]

const CAMERA_OPTIONS: Array<{ key: CameraPreset; label: string; shortcut: string }> = [
  { key: 'iso', label: 'ISO', shortcut: '1' },
  { key: 'top', label: 'TOP', shortcut: '2' },
  { key: 'control', label: 'CTRL', shortcut: '3' },
  { key: 'workloads', label: 'WORK', shortcut: '4' },
]

export function TopCommandBar() {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const {
    activeView,
    mode,
    scenarios,
    scenarioId,
    stepIndex,
    layers,
    cameraPreset,
    leftOpen,
    rightOpen,
    sandboxOverride,
    importError,
    setActiveView,
    toggleLayer,
    setCameraPreset,
    setLeftOpen,
    setRightOpen,
    loadCustomScenario,
    clearImportError,
  } = useClusterStore()

  const { templateId, manifests, runtime, openTour } = useSimulationStore()
  const simReconciled = useMemo(
    () => reconcileCluster(manifests, runtime),
    [manifests, runtime],
  )

  const activeScenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0]
  const currentStep = activeScenario.steps[stepIndex] ?? activeScenario.steps[0]

  const is3DView = activeView === 'simulation' || activeView === 'scenarios'
  const effectiveNodes =
    activeView === 'simulation'
      ? simReconciled.nodes
      : sandboxOverride?.nodes ?? currentStep.nodes
  const effectiveStatus =
    activeView === 'simulation'
      ? simReconciled.gitOpsStatus
      : sandboxOverride?.gitOpsStatus ?? currentStep.gitOpsStatus

  const statusStyle = GITOPS_STATUS_STYLE[effectiveStatus] ?? GITOPS_STATUS_STYLE.Synced

  const pods = effectiveNodes.filter((n) => n.kind === 'pod')
  const readyPods = pods.filter((n) => n.health === 'synced' || n.health === 'out-of-sync').length

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as Scenario
      loadCustomScenario(parsed)
    } catch {
      loadCustomScenario({} as Scenario)
    } finally {
      e.target.value = ''
    }
  }

  return (
    <>
      <header className="rail-surface fixed inset-x-0 top-0 z-30 flex h-13 items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-3">
        {/* Left: Rail Toggle + Brand + 3-Section Switcher */}
        <div className="flex min-w-0 items-center gap-2">
          {is3DView && (
            <button
              type="button"
              onClick={() => setLeftOpen(!leftOpen)}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition cursor-pointer ${
                leftOpen
                  ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                  : 'border-[var(--border-hairline)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
              }`}
              title="좌측 패널 토글"
              aria-label="좌측 패널 토글"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          )}

          <div className="flex items-center gap-2">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0 text-[#7ca4cc]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <polygon points="12,2.5 20.5,7.2 20.5,16.8 12,21.5 3.5,16.8 3.5,7.2" />
              <circle cx="12" cy="12" r="2.6" fill="currentColor" />
              <line x1="12" y1="2.5" x2="12" y2="9.4" />
              <line x1="20.5" y1="16.8" x2="14.3" y2="13.3" />
              <line x1="3.5" y1="16.8" x2="9.7" y2="13.3" />
            </svg>
            <h1 className="font-display hidden truncate text-sm font-semibold tracking-tight text-[var(--ink-primary)] sm:block">
              K8s · GitOps
            </h1>
          </div>

          {/* 3-Tab View Switcher */}
          <nav
            aria-label="화면 모드 전환"
            className="ml-1 flex shrink-0 items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5"
          >
            <button
              type="button"
              onClick={() => setActiveView('simulation')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer sm:text-[13px] ${
                activeView === 'simulation'
                  ? 'bg-white/[0.10] text-[#f0f2f6]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
              }`}
            >
              <Sliders className="h-3.5 w-3.5 shrink-0 text-[#7ca4cc]" />
              <span>시뮬레이션</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('scenarios')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer sm:text-[13px] ${
                activeView === 'scenarios'
                  ? 'bg-white/[0.10] text-[#f0f2f6]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
              }`}
            >
              <PlayCircle className="h-3.5 w-3.5 shrink-0 text-[#b3a188]" />
              <span>시나리오</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('guide')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer sm:text-[13px] ${
                activeView === 'guide'
                  ? 'bg-white/[0.10] text-[#f0f2f6]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#6ca88e]" />
              <span>리소스 가이드</span>
            </button>
          </nav>

          {activeView === 'scenarios' && (
            <span
              className={`font-mono-tech ml-1 hidden shrink-0 whitespace-nowrap rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-xs font-medium text-[var(--ink-secondary)] ${
                sandboxOverride || mode === 'live' ? 'md:inline-block' : '2xl:inline-block'
              }`}
            >
              {sandboxOverride ? 'Sandbox' : mode === 'live' ? 'Live Replay' : '8 Scenarios'}
            </span>
          )}
        </div>

        {/* Center Telemetry Strip */}
        {is3DView ? (
          <div className="hidden shrink-0 items-center gap-2 xl:flex">
            <div className="font-mono-tech flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-1 text-xs text-[var(--ink-secondary)]">
              <span>NODES {effectiveNodes.length}</span>
              <span className="text-[var(--ink-muted)]">/</span>
              <span>
                PODS {readyPods}/{pods.length}
              </span>
            </div>

            <div
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium ${statusStyle.border} ${statusStyle.bg} ${statusStyle.text}`}
            >
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusStyle.dot}`} />
              <GitBranch className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono-tech">
                {activeView === 'simulation' ? `Cluster: ${effectiveStatus}` : `Argo CD: ${effectiveStatus}`}
              </span>
            </div>
          </div>
        ) : (
          <div className="font-mono-tech hidden items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3 py-1 text-xs text-[var(--ink-secondary)] lg:flex">
            <span>8 CORE MANIFESTS</span>
            <span className="text-[var(--ink-muted)]">·</span>
            <span>ARCHITECTURE &amp; YAML ANATOMY</span>
          </div>
        )}

        {/* Right Controls */}
        {is3DView ? (
          <div className="flex items-center gap-1.5">
            <div className="hidden items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5 md:flex">
              {LAYER_OPTIONS.map((item) => {
                const active = layers[item.key]
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleLayer(item.key)}
                    className={`flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
                    }`}
                  >
                    {item.swatch && (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: active ? item.swatch : 'oklch(0.45 0.008 255)',
                        }}
                      />
                    )}
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>

            <div className="hidden items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5 sm:flex">
              {CAMERA_OPTIONS.map((cam) => {
                const active = cameraPreset === cam.key
                return (
                  <button
                    key={cam.key}
                    type="button"
                    onClick={() => setCameraPreset(cam.key)}
                    title={`카메라 ${cam.label} (단축키 ${cam.shortcut})`}
                    className={`font-mono-tech rounded px-2 py-1 text-[11.5px] font-medium transition cursor-pointer ${
                      active
                        ? 'bg-white/[0.10] text-[#f0f2f6]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
                    }`}
                  >
                    {cam.label}
                  </button>
                )
              })}
            </div>

            {activeView === 'scenarios' && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--ink-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated-hover)] cursor-pointer"
                  title="스냅샷 JSON 불러오기"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0 text-[#7ca4cc]" />
                  <span className="hidden sm:inline">스냅샷</span>
                </button>
              </>
            )}

            {activeView === 'simulation' && (
              <button
                type="button"
                onClick={() =>
                  openTour(templateId === 'empty' && manifests.length === 0 ? 'empty' : 'main')
                }
                className="flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-white/[0.24] hover:bg-[var(--bg-elevated)] hover:text-[#eceff4] cursor-pointer"
                title="시뮬레이션 사용 가이드 다시 보기"
                aria-label="시뮬레이션 사용 가이드"
              >
                <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#7ca4cc]" />
                <span className="hidden 2xl:inline">가이드</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setRightOpen(!rightOpen)}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition cursor-pointer ${
                rightOpen
                  ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                  : 'border-[var(--border-hairline)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
              }`}
              title="우측 패널 토글"
              aria-label="우측 패널 토글"
            >
              <PanelRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('simulation')}
              className="flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--ink-primary)] transition hover:bg-[var(--bg-elevated-hover)] cursor-pointer"
            >
              <Box className="h-3.5 w-3.5 text-[#7ca4cc]" />
              <span>시뮬레이션으로</span>
            </button>
          </div>
        )}
      </header>

      {importError && (
        <div className="fixed left-1/2 top-16 z-40 flex -translate-x-1/2 items-center gap-2 rounded-md border border-[#c97074]/45 bg-[#1e1518]/95 px-3.5 py-2 text-xs text-[#dfa5a8] backdrop-blur-md shadow-xl">
          <span>{importError}</span>
          <button type="button" onClick={clearImportError} className="hover:text-white cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  )
}
