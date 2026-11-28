import { useRef, useState, type ChangeEvent } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  GitBranch,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  Terminal,
  Upload,
  X,
} from 'lucide-react'
import {
  useClusterStore,
  type CameraPreset,
  type CategoryFilter,
  type SceneLayers,
} from '../store/useClusterStore'
import type { Scenario } from '../types/topology'

const GITOPS_STATUS_STYLE: Record<
  string,
  { dot: string; text: string; border: string; bg: string }
> = {
  Synced: {
    dot: 'bg-[#2ec28b]',
    text: 'text-[#2ec28b]',
    border: 'border-[#2ec28b]/35',
    bg: 'bg-[#2ec28b]/10',
  },
  Progressing: {
    dot: 'bg-[#49b3f2]',
    text: 'text-[#49b3f2]',
    border: 'border-[#49b3f2]/35',
    bg: 'bg-[#49b3f2]/10',
  },
  OutOfSync: {
    dot: 'bg-[#e8a838]',
    text: 'text-[#e8a838]',
    border: 'border-[#e8a838]/35',
    bg: 'bg-[#e8a838]/10',
  },
  Degraded: {
    dot: 'bg-[#ea5b65]',
    text: 'text-[#ea5b65]',
    border: 'border-[#ea5b65]/35',
    bg: 'bg-[#ea5b65]/10',
  },
}

const LAYER_OPTIONS: Array<{ key: keyof SceneLayers; label: string; swatch?: string }> = [
  { key: 'gitops', label: 'GitOps', swatch: '#49b3f2' },
  { key: 'traffic', label: 'Traffic', swatch: '#2ec28b' },
  { key: 'owns', label: 'Owns', swatch: '#c5a880' },
  { key: 'labels', label: 'Labels' },
]

const CAMERA_OPTIONS: Array<{ key: CameraPreset; label: string; shortcut: string }> = [
  { key: 'iso', label: 'ISO', shortcut: '1' },
  { key: 'top', label: 'TOP', shortcut: '2' },
  { key: 'control', label: 'CTRL', shortcut: '3' },
  { key: 'workloads', label: 'WORK', shortcut: '4' },
]

const CATEGORY_FILTERS: Array<{ value: CategoryFilter; label: string }> = [
  { value: 'All', label: '전체' },
  { value: 'GitOps', label: 'GitOps' },
  { value: 'Resilience', label: '복구' },
  { value: 'Release', label: '배포' },
  { value: 'Scaling', label: '스케일' },
  { value: 'Overlay', label: '오버레이' },
]

export function ControlPanel() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [cmdCopied, setCmdCopied] = useState(false)

  const {
    mode,
    scenarios,
    scenarioId,
    stepIndex,
    isPlaying,
    playbackSpeed,
    categoryFilter,
    layers,
    cameraPreset,
    leftOpen,
    rightOpen,
    sandboxOverride,
    importError,
    setScenario,
    setStep,
    nextStep,
    prevStep,
    togglePlaying,
    cyclePlaybackSpeed,
    setCategoryFilter,
    toggleLayer,
    setCameraPreset,
    setLeftOpen,
    setRightOpen,
    resetSandbox,
    loadCustomScenario,
    clearImportError,
  } = useClusterStore()

  const activeScenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0]
  const currentStep = activeScenario.steps[stepIndex] ?? activeScenario.steps[0]

  const effectiveNodes = sandboxOverride?.nodes ?? currentStep.nodes
  const effectiveStatus = sandboxOverride?.gitOpsStatus ?? currentStep.gitOpsStatus
  const statusStyle = GITOPS_STATUS_STYLE[effectiveStatus] ?? GITOPS_STATUS_STYLE.Synced

  const pods = effectiveNodes.filter((n) => n.kind === 'pod')
  const readyPods = pods.filter((n) => n.health === 'synced' || n.health === 'out-of-sync').length

  const hasLiveScenario = scenarios.some((s) => s.category === 'Live')
  const categoryItems = hasLiveScenario
    ? [...CATEGORY_FILTERS, { value: 'Live' as const, label: 'Live' }]
    : CATEGORY_FILTERS

  const visibleScenarios =
    categoryFilter === 'All'
      ? scenarios
      : scenarios.filter((s) => (s.category ?? 'GitOps') === categoryFilter)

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

  const handleCopyCommand = async () => {
    if (!currentStep.command) return
    await navigator.clipboard.writeText(currentStep.command)
    setCmdCopied(true)
    setTimeout(() => setCmdCopied(false), 1400)
  }

  const dockDesktopBounds = `${leftOpen ? 'lg:left-[19.5rem]' : 'lg:left-4'} ${
    rightOpen ? 'lg:right-[23rem]' : 'lg:right-4'
  }`

  return (
    <>
      {/* Top Architectural Command Bar (52px) */}
      <header className="rail-surface fixed inset-x-0 top-0 z-30 flex h-13 items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-3">
        {/* Brand + Left Drawer Toggle */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setLeftOpen(!leftOpen)}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition cursor-pointer ${
              leftOpen
                ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                : 'border-[var(--border-hairline)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
            }`}
            title="시나리오 레일 토글"
            aria-label="시나리오 레일 토글"
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 shrink-0 text-[#49b3f2]"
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
            <div className="flex items-center gap-2">
              <h1 className="font-display truncate text-sm font-semibold tracking-tight text-[var(--ink-primary)]">
                K8s · GitOps
              </h1>
              <span className="font-mono-tech hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)] sm:inline-block">
                {sandboxOverride ? 'Sandbox' : mode === 'live' ? 'Live Replay' : 'Simulation'}
              </span>
            </div>
          </div>
        </div>

        {/* Center Telemetry Strip */}
        <div className="hidden items-center gap-3 xl:flex">
          <div className="font-mono-tech flex items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)]">
            <span>NODES {effectiveNodes.length}</span>
            <span className="text-[var(--ink-muted)]">/</span>
            <span>
              PODS {readyPods}/{pods.length}
            </span>
          </div>

          <div
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium ${statusStyle.border} ${statusStyle.bg} ${statusStyle.text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.dot}`} />
            <GitBranch className="h-3 w-3" />
            <span className="font-mono-tech">Argo CD: {effectiveStatus}</span>
          </div>
        </div>

        {/* Right Controls: Layers, Camera Presets, Snapshot Import, Inspector Toggle */}
        <div className="flex items-center gap-1.5">
          {/* Layer toggles */}
          <div className="hidden items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5 md:flex">
            {LAYER_OPTIONS.map((item) => {
              const active = layers[item.key]
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleLayer(item.key)}
                  className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
                  }`}
                >
                  {item.swatch && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: active ? item.swatch : 'oklch(0.42 0.015 245)',
                      }}
                    />
                  )}
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>

          {/* Camera Presets */}
          <div className="hidden items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-0.5 sm:flex">
            {CAMERA_OPTIONS.map((cam) => {
              const active = cameraPreset === cam.key
              return (
                <button
                  key={cam.key}
                  type="button"
                  onClick={() => setCameraPreset(cam.key)}
                  title={`카메라 ${cam.label} (단축키 ${cam.shortcut})`}
                  className={`font-mono-tech rounded px-2 py-1 text-[10.5px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[#49b3f2]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]'
                  }`}
                >
                  {cam.label}
                </button>
              )
            })}
          </div>

          {/* Snapshot Upload */}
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
            className="flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--ink-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated-hover)] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5 text-[#49b3f2]" />
            <span className="hidden sm:inline">스냅샷 불러오기</span>
          </button>

          {/* Inspector Toggle */}
          <button
            type="button"
            onClick={() => setRightOpen(!rightOpen)}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition cursor-pointer ${
              rightOpen
                ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                : 'border-[var(--border-hairline)] bg-transparent text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
            }`}
            title="리소스 인스펙터 토글"
            aria-label="리소스 인스펙터 토글"
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Import Error Toast */}
      {importError && (
        <div className="fixed left-1/2 top-16 z-40 flex -translate-x-1/2 items-center gap-2 rounded-md border border-[#ea5b65]/45 bg-[#1b1116]/95 px-3.5 py-2 text-xs text-[#f6b8bd] backdrop-blur-md shadow-xl">
          <span>{importError}</span>
          <button type="button" onClick={clearImportError} className="hover:text-white cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Mobile Drawer Scrim */}
      {leftOpen && (
        <div
          className="fixed inset-0 top-13 z-[26] bg-black/50 lg:hidden"
          onClick={() => setLeftOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Docked Scenario Rail */}
      <aside
        className={`rail-surface fixed bottom-0 left-0 top-13 z-[28] flex w-[18.5rem] flex-col border-r border-[var(--border-hairline)] transition-transform duration-200 ${
          leftOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
              Scenarios
            </span>
            <span className="font-mono-tech rounded bg-[var(--bg-well)] px-1.5 py-0.5 text-[10px] text-[var(--ink-secondary)]">
              {visibleScenarios.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLeftOpen(false)}
            className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] lg:hidden cursor-pointer"
            aria-label="시나리오 창 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-0.5 overflow-x-auto border-b border-[var(--border-hairline)] px-2.5 py-2">
          {categoryItems.map((cat) => {
            const active = categoryFilter === cat.value
            return (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategoryFilter(cat.value)}
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium transition cursor-pointer ${
                  active
                    ? 'border border-[#49b3f2]/35 bg-[#49b3f2]/18 text-[#49b3f2]'
                    : 'border border-transparent text-[var(--ink-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-secondary)]'
                }`}
              >
                {cat.label}
              </button>
            )
          })}
        </div>

        {/* Hairline-divided Scenario List */}
        <div className="hud-scroll min-h-0 flex-1 overflow-y-auto divide-y divide-[var(--border-hairline)]">
          {visibleScenarios.map((scenario) => {
            const active = scenario.id === activeScenario.id
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => {
                  setScenario(scenario.id)
                  if (window.innerWidth < 1024) setLeftOpen(false)
                }}
                className={`relative flex w-full flex-col gap-1 px-3.5 py-2.5 text-left transition cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-elevated)]/85'
                    : 'hover:bg-[var(--bg-elevated)]/45'
                }`}
              >
                {active && (
                  <span className="absolute inset-y-0 left-0 w-0.5 bg-[#49b3f2]" />
                )}
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`text-xs font-semibold leading-snug ${
                      active ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {scenario.title}
                  </span>
                  <span className="font-mono-tech shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-1.5 py-0.5 text-[9.5px] text-[#49b3f2]">
                    {scenario.badge}
                  </span>
                </div>
                <p className="line-clamp-2 text-[11px] leading-relaxed text-[var(--ink-muted)]">
                  {scenario.subtitle}
                </p>
                <div className="font-mono-tech mt-0.5 flex items-center gap-2 text-[9.5px] text-[var(--ink-muted)]">
                  <span>{scenario.steps.length} STEPS</span>
                  {scenario.difficulty && (
                    <>
                      <span>·</span>
                      <span>{scenario.difficulty}</span>
                    </>
                  )}
                </div>
              </button>
            )
          })}
        </div>

        {/* Footer Legend & Shortcuts */}
        <div className="border-t border-[var(--border-hairline)] px-3.5 py-2.5 text-[10px] text-[var(--ink-muted)]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-3 rounded-full bg-[#49b3f2]" /> GitOps
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-3 rounded-full bg-[#2ec28b]" /> Traffic
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-3 rounded-full bg-[#c5a880]" /> Owns
            </span>
          </div>
          <div className="font-mono-tech mt-1.5 text-[9.5px] text-[oklch(0.48_0.015_245)]">
            ←/→ 단계 · Space 재생 · 1-4 카메라
          </div>
        </div>
      </aside>

      {/* Bottom Centered CLI & Timeline Dock */}
      <section
        className={`rail-surface fixed bottom-3 left-3 right-3 z-20 mx-auto max-w-4xl rounded-lg border border-[var(--border-hairline)] p-3 shadow-2xl transition-all duration-200 ${dockDesktopBounds}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-mono-tech shrink-0 rounded border border-[#49b3f2]/35 bg-[#49b3f2]/12 px-2 py-0.5 text-[10.5px] font-semibold text-[#49b3f2]">
              STEP {String(stepIndex + 1).padStart(2, '0')}/{String(activeScenario.steps.length).padStart(2, '0')}
            </span>
            <h2 className="font-display truncate text-xs font-semibold text-[var(--ink-primary)] sm:text-sm">
              {currentStep.title}
            </h2>
            {sandboxOverride && (
              <span className="font-mono-tech shrink-0 rounded border border-[#e8a838]/40 bg-[#e8a838]/12 px-1.5 py-0.5 text-[10px] text-[#e8a838]">
                {sandboxOverride.note}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {sandboxOverride && (
              <button
                type="button"
                onClick={resetSandbox}
                className="flex h-7 items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 text-[11px] text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                title="샌드박스 변경 초기화"
              >
                <RotateCcw className="h-3 w-3" />
                <span className="hidden sm:inline">원상복구</span>
              </button>
            )}

            <button
              type="button"
              onClick={cyclePlaybackSpeed}
              className="font-mono-tech h-7 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 text-[10.5px] text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
              title="재생 속도 변경"
            >
              {playbackSpeed}×
            </button>

            <button
              type="button"
              onClick={prevStep}
              disabled={stepIndex === 0}
              className="flex h-7 w-7 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] transition hover:border-[var(--border-strong)] disabled:opacity-35 cursor-pointer"
              title="이전 단계 (←)"
              aria-label="이전 단계"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={togglePlaying}
              className="flex h-7 items-center gap-1.5 rounded border border-[#49b3f2]/40 bg-[#49b3f2]/15 px-2.5 text-[11px] font-medium text-[#7cc4f5] transition hover:bg-[#49b3f2]/25 cursor-pointer"
              title="자동 재생/일시정지 (Space)"
            >
              {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              <span>{isPlaying ? '일시정지' : '자동 재생'}</span>
            </button>

            <button
              type="button"
              onClick={nextStep}
              className="flex h-7 w-7 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] transition hover:border-[var(--border-strong)] cursor-pointer"
              title="다음 단계 (→)"
              aria-label="다음 단계"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
          {currentStep.description}
        </p>

        {currentStep.command && (
          <div className="well-surface mt-2 flex items-center justify-between gap-2 rounded border border-[var(--border-hairline)] px-2.5 py-1.5">
            <div className="font-mono-tech flex min-w-0 items-center gap-2 text-[11px] text-[#2ec28b]">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
              <code className="overflow-x-auto whitespace-nowrap">{currentStep.command}</code>
            </div>
            <button
              type="button"
              onClick={handleCopyCommand}
              className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[var(--ink-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] cursor-pointer"
              title="명령어 복사"
            >
              {cmdCopied ? (
                <>
                  <Check className="h-3 w-3 text-[#2ec28b]" />
                  <span className="text-[#2ec28b]">복사됨</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span className="hidden sm:inline">복사</span>
                </>
              )}
            </button>
          </div>
        )}

        <div className="mt-2.5 flex gap-1.5">
          {activeScenario.steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(idx)}
              className={`h-1 flex-1 rounded-full transition cursor-pointer ${
                idx === stepIndex
                  ? 'bg-[#49b3f2]'
                  : idx < stepIndex
                    ? 'bg-[#49b3f2]/45'
                    : 'bg-[var(--bg-elevated)] hover:bg-[oklch(0.32_0.02_248)]'
              }`}
              title={`${idx + 1}. ${s.title}`}
            />
          ))}
        </div>
      </section>
    </>
  )
}
