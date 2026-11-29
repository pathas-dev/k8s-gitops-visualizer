import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  BookOpen,
  GraduationCap,
  GitBranch,
  HelpCircle,
  Moon,
  PanelLeft,
  PanelRight,
  PlayCircle,
  Settings2,
  Sliders,
  Sun,
  Upload,
  X,
} from 'lucide-react'
import { reconcileCluster } from '../engine/k8sReconciler'
import {
  useClusterStore,
  type AppView,
  type CameraPreset,
  type SceneLayers,
} from '../store/useClusterStore'
import { useSimulationStore } from '../store/useSimulationStore'
import type { Scenario } from '../types/topology'
import { EDGE_COLOR } from './topologyStyles'

const GITOPS_STATUS_STYLE: Record<
  string,
  { dot: string; text: string; border: string; bg: string }
> = {
  Synced: {
    dot: 'bg-[#6ca88e]',
    text: 'text-[var(--ink-green-soft)]',
    border: 'border-[#6ca88e]/35',
    bg: 'bg-[#6ca88e]/10',
  },
  Progressing: {
    dot: 'bg-[#7ca4cc]',
    text: 'text-[var(--ink-blue-soft)]',
    border: 'border-[#7ca4cc]/35',
    bg: 'bg-[#7ca4cc]/10',
  },
  OutOfSync: {
    dot: 'bg-[#c89f5d]',
    text: 'text-[var(--ink-amber-soft)]',
    border: 'border-[#c89f5d]/35',
    bg: 'bg-[#c89f5d]/10',
  },
  Degraded: {
    dot: 'bg-[#c97074]',
    text: 'text-[var(--ink-red-soft)]',
    border: 'border-[#c97074]/35',
    bg: 'bg-[#c97074]/10',
  },
}

const LAYER_OPTIONS: Array<{ key: keyof SceneLayers; label: string; swatch?: string }> = [
  { key: 'gitops', label: 'GitOps', swatch: EDGE_COLOR.gitops },
  { key: 'traffic', label: 'Traffic', swatch: EDGE_COLOR.traffic },
  { key: 'owns', label: 'Owns', swatch: EDGE_COLOR.owns },
  { key: 'reference', label: 'Refs', swatch: EDGE_COLOR.reference },
  { key: 'labels', label: 'Labels' },
]

const APP_VIEWS = [
  { id: 'learn', label: '처음 배우기', compact: '입문', icon: GraduationCap },
  { id: 'simulation', label: '시뮬레이션', compact: '실험', icon: Sliders },
  { id: 'scenarios', label: '시나리오', compact: '시나리오', icon: PlayCircle },
  { id: 'guide', label: '리소스 가이드', compact: '가이드', icon: BookOpen },
] as const satisfies ReadonlyArray<{ id: AppView; label: string; compact: string; icon: typeof BookOpen }>

const CAMERA_OPTIONS: Array<{ key: CameraPreset; label: string; shortcut: string }> = [
  { key: 'iso', label: 'ISO', shortcut: '1' },
  { key: 'top', label: 'TOP', shortcut: '2' },
  { key: 'control', label: 'CTRL', shortcut: '3' },
  { key: 'workloads', label: 'WORK', shortcut: '4' },
]

export function TopCommandBar({ lightTheme, onToggleTheme }: { lightTheme: boolean; onToggleTheme: () => void }) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [viewControlsOpen, setViewControlsOpen] = useState(false)

  const {
    activeView,
    mode,
    scenarios,
    scenarioId,
    stepIndex,
    layers,
    topologyView,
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

  const showsTopology = activeView === 'simulation' || activeView === 'scenarios'
  const effectiveNodes =
    activeView === 'simulation'
      ? simReconciled.nodes
      : sandboxOverride?.nodes ?? currentStep.nodes
  const effectiveStatus =
    activeView === 'simulation'
      ? simReconciled.gitOpsStatus
      : sandboxOverride?.gitOpsStatus ?? currentStep.gitOpsStatus

  const statusStyle = effectiveStatus ? GITOPS_STATUS_STYLE[effectiveStatus] : undefined

  const pods = effectiveNodes.filter((n) => n.kind === 'pod')
  const readyPods = pods.filter((n) => n.health === 'synced' || n.health === 'out-of-sync').length
  const argoStatus = activeView === 'scenarios' && effectiveNodes.some((n) => n.kind === 'argocd')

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
      <header className="rail-surface fixed inset-x-0 top-0 z-30 flex h-[var(--app-header-height)] items-start justify-between gap-2 border-b border-[var(--border-hairline)] px-3 pt-2 sm:items-center sm:pt-0">
        {/* Left: Rail Toggle, Brand and Navigation */}
        <div className="flex h-11 min-w-0 items-center gap-2 sm:h-auto">
          {showsTopology && (
            <button
              type="button"
              onClick={() => setLeftOpen(!leftOpen)}
              className={`flex size-11 shrink-0 items-center justify-center rounded-md border transition cursor-pointer sm:size-8 ${
                leftOpen
                  ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                  : 'border-[var(--border-hairline)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
              }`}
              title="좌측 패널 토글"
              id="left-topology-toggle"
              aria-label="좌측 패널 토글"
              aria-controls="left-topology-panel"
              aria-expanded={leftOpen}
            >
              <PanelLeft className="h-4 w-4" />
            </button>
          )}

          <div className="flex min-w-0 items-center gap-2">
            <img src="/cluster.svg" width="26" height="26" className="shrink-0" alt="" />
            <h1 className={`font-display truncate text-sm font-semibold tracking-tight text-[var(--ink-primary)] ${showsTopology ? 'hidden min-[420px]:block' : ''}`}>
              K8s · GitOps
            </h1>
          </div>

          <nav
            aria-label="화면 모드 전환"
            className="absolute inset-x-3 top-16 grid grid-cols-4 gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-1 sm:static sm:flex sm:shrink-0 sm:items-center sm:gap-0 sm:p-0.5"
          >
            {APP_VIEWS.map(({ id, label, compact, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-label={label}
                aria-current={activeView === id ? 'page' : undefined}
                onClick={() => setActiveView(id)}
                className={`flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded px-1.5 py-1 text-xs font-medium transition cursor-pointer sm:min-h-0 md:px-2.5 md:text-[13px] ${
                  activeView === id
                    ? 'bg-[var(--bg-selection)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
                }`}
              >
                <Icon aria-hidden="true" className="hidden size-3.5 shrink-0 text-[var(--ink-blue)] md:block" />
                <span className="hidden md:inline">{label}</span>
                <span className="md:hidden">{compact}</span>
              </button>
            ))}
          </nav>

          {activeView === 'scenarios' && (sandboxOverride || mode === 'live') && (
            <span className="font-mono-tech ml-1 hidden shrink-0 whitespace-nowrap rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-xs font-medium text-[var(--ink-secondary)] md:inline-block">
              {sandboxOverride ? 'Sandbox' : 'Live Replay'}
            </span>
          )}
        </div>

        {/* Center Telemetry Strip */}
        {showsTopology ? (
          <div className="hidden shrink-0 items-center gap-2 min-[1480px]:flex">
            <div className={`font-mono-tech hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] ${activeView === 'scenarios' && (sandboxOverride || mode === 'live') ? 'min-[1640px]:flex' : 'min-[1600px]:flex'}`}>
              <span>NODES {effectiveNodes.length}</span>
              <span className="text-[var(--ink-muted)]">/</span>
              <span>
                PODS {readyPods}/{pods.length}
              </span>
            </div>

            {statusStyle && (
              <div
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium ${statusStyle.border} ${statusStyle.bg} ${statusStyle.text}`}
              >
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusStyle.dot}`} />
                <GitBranch className="h-3.5 w-3.5 shrink-0" />
                <span className="font-mono-tech">
                  {sandboxOverride && activeView === 'scenarios' ? 'Sandbox' : argoStatus ? 'Argo CD' : 'Cluster'}: {effectiveStatus}
                </span>
              </div>
            )}
          </div>
        ) : activeView === 'guide' ? (
          <div className="font-mono-tech hidden items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3 py-1 text-xs text-[var(--ink-secondary)] lg:flex">
            <span>ARCHITECTURE &amp; YAML ANATOMY</span>
          </div>
        ) : null}

        {/* Right Controls */}
        <div className="flex h-11 shrink-0 items-center gap-2 sm:h-auto sm:gap-1.5">
          {showsTopology && (
            <>
              <div
                className="relative flex items-center gap-1.5"
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setViewControlsOpen(false)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && viewControlsOpen) {
                    event.currentTarget.querySelector('button')?.focus()
                    setViewControlsOpen(false)
                  }
                }}
              >
                <button
                  type="button"
                  aria-label="토폴로지 보기 설정"
                  aria-expanded={viewControlsOpen}
                  onClick={() => setViewControlsOpen(!viewControlsOpen)}
                  className="flex size-11 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-blue)] cursor-pointer sm:size-8 min-[1180px]:hidden"
                >
                  <Settings2 className="h-4 w-4" />
                </button>
                <div className={`gap-1.5 min-[1180px]:static min-[1180px]:flex min-[1180px]:flex-row min-[1180px]:border-0 min-[1180px]:bg-transparent min-[1180px]:p-0 min-[1180px]:shadow-none ${
                  viewControlsOpen
                    ? 'fixed right-3 top-[calc(var(--app-header-height)+0.5rem)] flex max-w-[calc(100vw-1.5rem)] flex-col items-start rounded-md border border-[var(--border-strong)] bg-[var(--bg-label)] p-2 shadow-lg sm:absolute sm:right-0 sm:top-10'
                    : 'hidden'
                }`}>
                  <div className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5">
                    {LAYER_OPTIONS.map((item) => {
                      const active = layers[item.key]
                      return (
                        <button
                          key={item.key}
                          type="button"
                          aria-pressed={active}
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

                  {topologyView === '3d' && (
                    <div className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5">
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
                                ? 'bg-[var(--bg-selection)] text-[var(--ink-primary)]'
                                : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
                            }`}
                          >
                            {cam.label}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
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
                    className="flex size-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--ink-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated-hover)] cursor-pointer sm:h-8 sm:w-auto sm:px-2.5"
                    title="스냅샷 JSON 불러오기"
                    aria-label="스냅샷 JSON 불러오기"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0 text-[var(--ink-blue)]" />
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
                  className="flex size-11 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] cursor-pointer sm:h-8 sm:w-auto sm:px-2.5"
                  title="시뮬레이션 사용 가이드 다시 보기"
                  aria-label="시뮬레이션 사용 가이드"
                >
                  <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[var(--ink-blue)]" />
                  <span className="hidden 2xl:inline">가이드</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setRightOpen(!rightOpen)}
                className={`flex size-11 shrink-0 items-center justify-center rounded-md border transition cursor-pointer sm:size-8 ${
                  rightOpen
                    ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                    : 'border-[var(--border-hairline)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                }`}
                title="우측 패널 토글"
                id="right-topology-toggle"
                aria-label="우측 패널 토글"
                aria-controls="right-topology-panel"
                aria-expanded={rightOpen}
              >
                <PanelRight className="h-4 w-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            title={lightTheme ? '다크 모드로 전환' : '라이트 모드로 전환'}
            aria-label={lightTheme ? '다크 모드로 전환' : '라이트 모드로 전환'}
            className="flex size-11 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer sm:size-8"
          >
            {lightTheme ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {importError && (
        <div className="fixed left-1/2 top-[calc(var(--app-header-height)+0.75rem)] z-40 flex -translate-x-1/2 items-center gap-2 rounded-md border border-[#c97074]/45 bg-[var(--bg-error)] px-3.5 py-2 text-xs text-[var(--ink-red-soft)] backdrop-blur-md shadow-xl">
          <span>{importError}</span>
          <button type="button" onClick={clearImportError} className="hover:text-[var(--ink-primary)] cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  )
}
