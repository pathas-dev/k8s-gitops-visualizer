import { useEffect, useRef, useState, type Ref } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Terminal,
  X,
} from 'lucide-react'
import {
  isCompactTopology,
  useClusterStore,
  type CategoryFilter,
} from '../store/useClusterStore'
import { useSimulationStore } from '../store/useSimulationStore'
import { LAB_GUIDE_URL } from '../data/scenarios'
import { traceHttpRequest } from '../engine/requestTrace'
import { RequestTrace } from './RequestTrace'

const CATEGORY_FILTERS: Array<{ value: CategoryFilter; label: string }> = [
  { value: 'All', label: '전체' },
  { value: 'GitOps', label: 'GitOps' },
  { value: 'Resilience', label: '복구' },
  { value: 'Release', label: '배포' },
  { value: 'Scaling', label: '스케일' },
  { value: 'Overlay', label: '오버레이' },
]

export function ControlPanel({ dockRef }: { dockRef: Ref<HTMLElement> }) {
  const [cmdCopied, setCmdCopied] = useState(false)
  const [requestPath, setRequestPath] = useState<string | null>(null)
  const activeScenarioButton = useRef<HTMLButtonElement>(null)

  const {
    scenarios,
    scenarioId,
    stepIndex,
    isPlaying,
    playbackSpeed,
    categoryFilter,
    leftOpen,
    rightOpen,
    topologyView,
    sandboxOverride,
    setActiveView,
    setScenario,
    selectNode,
    setStep,
    nextStep,
    prevStep,
    togglePlaying,
    cyclePlaybackSpeed,
    setCategoryFilter,
    setLeftOpen,
    setRightOpen,
    resetSandbox,
  } = useClusterStore()

  const importScenarioManifests = useSimulationStore((s) => s.importScenarioManifests)

  const activeScenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0]
  const currentStep = activeScenario.steps[stepIndex] ?? activeScenario.steps[0]
  const effectiveNodes = sandboxOverride?.nodes ?? currentStep.nodes
  const requestPaths = currentStep.requestPaths
  const trace = requestPath && requestPaths?.includes(requestPath)
    ? traceHttpRequest(effectiveNodes, sandboxOverride?.edges ?? currentStep.edges, requestPath)
    : null

  const hasLiveScenario = scenarios.some((s) => s.category === 'Live')
  const categoryItems = hasLiveScenario
    ? [...CATEGORY_FILTERS, { value: 'Live' as const, label: 'Live' }]
    : CATEGORY_FILTERS

  const visibleScenarios =
    categoryFilter === 'All'
      ? scenarios
      : scenarios.filter((s) => (s.category ?? 'GitOps') === categoryFilter)

  useEffect(() => {
    if (leftOpen) activeScenarioButton.current?.scrollIntoView({ block: 'nearest' })
  }, [activeScenario.id, categoryFilter, leftOpen])

  const handleCopyCommand = async () => {
    if (!currentStep.command) return
    await navigator.clipboard.writeText(currentStep.command)
    setCmdCopied(true)
    setTimeout(() => setCmdCopied(false), 1400)
  }

  const dockDesktopBounds = `${leftOpen ? 'xl:left-[19.5rem]' : 'xl:left-4'} ${
    rightOpen ? 'xl:right-[23rem]' : 'xl:right-4'
  }`

  return (
    <>
      {/* Mobile Drawer Scrim */}
      {leftOpen && (
        <div
          className="fixed inset-0 top-[var(--app-header-height)] z-[26] bg-black/50 xl:hidden"
          onClick={() => setLeftOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Docked Scenario Rail */}
      <aside
        id="left-topology-panel"
        inert={!leftOpen}
        className={`rail-surface fixed bottom-0 left-0 top-[var(--app-header-height)] z-[28] flex w-[18.5rem] flex-col border-r border-[var(--border-hairline)] transition-transform duration-200 ${
          leftOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <h2 className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Scenarios
            </h2>
            <span className="font-mono-tech rounded bg-[var(--bg-well)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)]">
              {visibleScenarios.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLeftOpen(false)}
            data-close-drawer
            className="grid size-8 cursor-pointer place-items-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] xl:hidden"
            aria-label="시나리오 창 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Filter Strip */}
        <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border-hairline)] px-2.5 py-2">
          {categoryItems.map((cat) => {
            const active = categoryFilter === cat.value
            return (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategoryFilter(cat.value)}
                className={`shrink-0 rounded px-1.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                  active
                    ? 'border border-[#7ca4cc]/40 bg-[#7ca4cc]/14 text-[var(--ink-blue-soft)]'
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
                ref={active ? activeScenarioButton : null}
                aria-current={active ? 'true' : undefined}
                onClick={() => {
                  setScenario(scenario.id)
                  if (isCompactTopology()) setLeftOpen(false)
                }}
                className={`relative flex w-full flex-col gap-1 px-3.5 py-3 text-left transition cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-elevated)]/85'
                    : 'hover:bg-[var(--bg-elevated)]/45'
                }`}
              >
                {active && (
                  <span className="absolute inset-y-0 left-0 w-0.5 bg-[#7ca4cc]" />
                )}
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`text-[13px] font-semibold leading-snug ${
                      active ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {scenario.title}
                  </span>
                  <span className="font-mono-tech shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-blue)]">
                    {scenario.badge}
                  </span>
                </div>
                <p className="line-clamp-2 text-xs leading-relaxed text-[var(--ink-muted)]">
                  {scenario.subtitle}
                </p>
                <div className="font-mono-tech mt-0.5 flex items-center gap-2 text-[11px] text-[var(--ink-muted)]">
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
        <div className="border-t border-[var(--border-hairline)] px-3.5 py-2.5 text-[11px] text-[var(--ink-muted)]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-3 rounded-full bg-[#7ca4cc]" /> GitOps
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-3 rounded-full bg-[#6ca88e]" /> Traffic
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-3 rounded-full bg-[#b3a188]" /> Owns
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-3 rounded-full bg-[#a996c1]" /> Refs
            </span>
          </div>
          <div className="font-mono-tech mt-1.5 text-[11px] text-[var(--ink-muted)]">
            ←/→ 단계 · Space 재생{topologyView === '3d' && ' · 1-4 카메라'}
          </div>
        </div>
      </aside>

      {/* Bottom Centered CLI & Timeline Dock */}
      <section
        ref={dockRef}
        className={`rail-surface hud-scroll fixed bottom-3 left-3 right-3 z-20 mx-auto max-w-4xl rounded-lg border border-[var(--border-hairline)] p-3.5 shadow-2xl transition-all duration-200 max-xl:max-h-[44dvh] max-xl:overflow-y-auto ${dockDesktopBounds}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-mono-tech shrink-0 rounded border border-[#7ca4cc]/40 bg-[#7ca4cc]/12 px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-blue-soft)]">
              STEP {String(stepIndex + 1).padStart(2, '0')}/{String(activeScenario.steps.length).padStart(2, '0')}
            </span>
            <h2 className="font-display truncate text-xs font-semibold text-[var(--ink-primary)] sm:text-sm">
              {currentStep.title}
            </h2>
            {sandboxOverride && (
              <span className="font-mono-tech shrink-0 rounded border border-[#c89f5d]/40 bg-[#c89f5d]/12 px-2 py-0.5 text-[11px] text-[var(--ink-amber-soft)]">
                {sandboxOverride.note}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                importScenarioManifests(effectiveNodes, activeScenario.title)
                setActiveView('simulation')
              }}
              className="flex h-8 items-center gap-1.5 rounded border border-[#7ca4cc]/35 bg-[#7ca4cc]/10 px-2.5 text-xs font-medium text-[var(--ink-blue-soft)] transition hover:bg-[#7ca4cc]/20 cursor-pointer"
              title="이 시나리오 구성을 시뮬레이션 페이지로 복제해 자유롭게 수정합니다"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">시뮬레이션으로 복사</span>
            </button>

            {sandboxOverride && (
              <button
                type="button"
                onClick={resetSandbox}
                className="flex h-8 items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 text-xs text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                title="샌드박스 변경 초기화"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">원상복구</span>
              </button>
            )}

            <button
              type="button"
              onClick={cyclePlaybackSpeed}
              className="font-mono-tech h-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 text-xs text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
              title="재생 속도 변경"
            >
              {playbackSpeed}×
            </button>

            <button
              type="button"
              onClick={prevStep}
              disabled={stepIndex === 0}
              className="flex size-10 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] transition hover:border-[var(--border-strong)] disabled:opacity-35 cursor-pointer sm:size-8"
              title="이전 단계 (←)"
              aria-label="이전 단계"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={togglePlaying}
              className="flex h-10 items-center gap-1.5 rounded border border-[#7ca4cc]/40 bg-[#7ca4cc]/14 px-3 text-xs font-medium text-[var(--ink-blue-soft)] transition hover:bg-[#7ca4cc]/24 cursor-pointer sm:h-8"
              title="자동 재생/일시정지 (Space)"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? '일시정지' : '자동 재생'}</span>
            </button>

            <button
              type="button"
              onClick={nextStep}
              className="flex size-10 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] transition hover:border-[var(--border-strong)] cursor-pointer sm:size-8"
              title="다음 단계 (→)"
              aria-label="다음 단계"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
          {currentStep.description}
        </p>

        {currentStep.command && (
          <div className="mt-2.5">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-xs text-[var(--ink-secondary)]">
              {currentStep.labSection && activeScenario.category !== 'Live' ? (
                <a href={`${LAB_GUIDE_URL}#${currentStep.labSection}`} target="_blank" rel="noreferrer" className="text-[var(--ink-blue-soft)] underline underline-offset-4">
                  로컬 실습 가이드
                </a>
              ) : <span>{activeScenario.category === 'Live' ? '스냅샷 명령' : '재생용 명령 예시'}</span>}
            </div>
            <div className="well-surface flex items-center justify-between gap-2 rounded border border-[var(--border-hairline)] px-3 py-2">
              <div className="font-mono-tech flex min-w-0 items-center gap-2 text-xs text-[var(--ink-green-soft)]">
                <Terminal className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                <code className="overflow-x-auto whitespace-nowrap">{currentStep.command}</code>
              </div>
              <button
                type="button"
                onClick={handleCopyCommand}
                className="flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[11px] text-[var(--ink-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] cursor-pointer"
                title="명령어 복사"
              >
                {cmdCopied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--ink-green)]" />
                    <span className="text-[var(--ink-green-soft)]">복사됨</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">복사</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}


        {requestPaths && (
          <div role="group" aria-label="요청 추적" className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {requestPaths.map((path) => (
              <button
                key={path}
                type="button"
                aria-pressed={requestPath === path}
                onClick={() => setRequestPath(path)}
                className={`font-mono-tech cursor-pointer rounded border px-2 py-1 text-xs ${requestPath === path
                  ? 'border-[#7ca4cc]/55 bg-[#7ca4cc]/15 text-[var(--ink-primary)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'}`}
              >
                GET {path}
              </button>
            ))}
          </div>
        )}
        {trace && <RequestTrace trace={trace} onSelectNode={(id) => {
          selectNode(id)
          setRightOpen(true)
        }} />}

        <div className="mt-2.5 flex gap-1.5">
          {activeScenario.steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(idx)}
              className={`h-1 flex-1 rounded-full transition cursor-pointer ${
                idx === stepIndex
                  ? 'bg-[#7ca4cc]'
                  : idx < stepIndex
                    ? 'bg-[#7ca4cc]/45'
                    : 'bg-[var(--bg-elevated)] hover:bg-[oklch(0.32_0.01_255)]'
              }`}
              title={`${idx + 1}. ${s.title}`}
            />
          ))}
        </div>
      </section>
    </>
  )
}
