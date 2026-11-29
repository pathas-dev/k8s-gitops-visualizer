import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  BookOpen,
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

  const showsTopology = activeView !== 'guide'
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
      <header className="rail-surface fixed inset-x-0 top-0 z-30 flex h-13 items-center justify-between gap-1.5 border-b border-[var(--border-hairline)] px-2 sm:gap-2 sm:px-3">
        {/* Left: Rail Toggle + Brand + 3-Section Switcher */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          {showsTopology && (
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

          <div className={`items-center gap-2 ${showsTopology ? 'hidden min-[420px]:flex' : 'flex'}`}>
            <img src="/cluster.svg" width="26" height="26" className="shrink-0" alt="" />
            <h1 className="font-display hidden truncate text-sm font-semibold tracking-tight text-[var(--ink-primary)] md:block">
              K8s · GitOps
            </h1>
          </div>

          {/* 3-Tab View Switcher */}
          <nav
            aria-label="화면 모드 전환"
            className="flex shrink-0 items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5"
          >
            <button
              type="button"
              onClick={() => setActiveView('simulation')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded px-1.5 py-1 text-xs font-medium transition cursor-pointer max-[360px]:px-1 max-[360px]:text-[11px] sm:px-2.5 sm:text-[13px] ${
                activeView === 'simulation'
                  ? 'bg-[var(--bg-selection)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
              }`}
            >
              <Sliders className="h-3.5 w-3.5 hidden shrink-0 text-[var(--ink-blue)] sm:block" />
              <span>시뮬레이션</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('scenarios')}
              className={`flex items-center gap-1.5 whitespace-nowrap rounded px-1.5 py-1 text-xs font-medium transition cursor-pointer max-[360px]:px-1 max-[360px]:text-[11px] sm:px-2.5 sm:text-[13px] ${
                activeView === 'scenarios'
                  ? 'bg-[var(--bg-selection)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
              }`}
            >
              <PlayCircle className="h-3.5 w-3.5 hidden shrink-0 text-[var(--ink-sand)] sm:block" />
              <span>시나리오</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('guide')}
              aria-label="리소스 가이드"
              className={`flex items-center gap-1.5 whitespace-nowrap rounded px-1.5 py-1 text-xs font-medium transition cursor-pointer max-[360px]:px-1 max-[360px]:text-[11px] sm:px-2.5 sm:text-[13px] ${
                activeView === 'guide'
                  ? 'bg-[var(--bg-selection)] text-[var(--ink-primary)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 hidden shrink-0 text-[var(--ink-green)] sm:block" />
              <span className="hidden min-[420px]:inline">리소스 가이드</span>
              <span className="min-[420px]:hidden">가이드</span>
            </button>
          </nav>

          {activeView === 'scenarios' && (sandboxOverride || mode === 'live') && (
            <span className="font-mono-tech ml-1 hidden shrink-0 whitespace-nowrap rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-xs font-medium text-[var(--ink-secondary)] md:inline-block">
              {sandboxOverride ? 'Sandbox' : 'Live Replay'}
            </span>
          )}
        </div>

        {/* Center Telemetry Strip */}
        {showsTopology ? (
          <div className="hidden shrink-0 items-center gap-2 min-[1360px]:flex">
            <div className={`font-mono-tech hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] ${activeView === 'scenarios' && (sandboxOverride || mode === 'live') ? 'min-[1520px]:flex' : 'min-[1440px]:flex'}`}>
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
                {argoStatus ? 'Argo CD' : 'Cluster'}: {effectiveStatus}
              </span>
            </div>
          </div>
        ) : (
          <div className="font-mono-tech hidden items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3 py-1 text-xs text-[var(--ink-secondary)] lg:flex">
            <span>ARCHITECTURE &amp; YAML ANATOMY</span>
          </div>
        )}

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {showsTopology && (
            <>
              <div
                className="relative hidden items-center gap-1.5 sm:flex"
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
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-blue)] cursor-pointer min-[1180px]:hidden"
                >
                  <Settings2 className="h-4 w-4" />
                </button>
                <div className={`gap-1.5 min-[1180px]:static min-[1180px]:flex min-[1180px]:flex-row min-[1180px]:border-0 min-[1180px]:bg-transparent min-[1180px]:p-0 min-[1180px]:shadow-none ${
                  viewControlsOpen
                    ? 'absolute right-0 top-10 flex flex-col items-start rounded-md border border-[var(--border-strong)] bg-[var(--bg-label)] p-2 shadow-lg'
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
                    className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--ink-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated-hover)] cursor-pointer"
                    title="스냅샷 JSON 불러오기"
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
                  className="flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] cursor-pointer sm:px-2.5"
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
            </>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            title={lightTheme ? '다크 모드로 전환' : '라이트 모드로 전환'}
            aria-label={lightTheme ? '다크 모드로 전환' : '라이트 모드로 전환'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            {lightTheme ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {importError && (
        <div className="fixed left-1/2 top-16 z-40 flex -translate-x-1/2 items-center gap-2 rounded-md border border-[#c97074]/45 bg-[var(--bg-error)] px-3.5 py-2 text-xs text-[var(--ink-red-soft)] backdrop-blur-md shadow-xl">
          <span>{importError}</span>
          <button type="button" onClick={clearImportError} className="hover:text-[var(--ink-primary)] cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  )
}
