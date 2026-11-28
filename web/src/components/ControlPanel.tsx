import { useRef, type ChangeEvent } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Layers,
  Pause,
  Play,
  Terminal,
  Upload,
  X,
} from 'lucide-react'
import { useClusterStore } from '../store/useClusterStore'
import type { Scenario } from '../types/topology'

const GITOPS_BADGE: Record<string, string> = {
  Synced: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  Progressing: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  OutOfSync: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  Degraded: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
}

export function ControlPanel() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const {
    mode,
    scenarios,
    scenarioId,
    stepIndex,
    isPlaying,
    importError,
    setScenario,
    setStep,
    nextStep,
    prevStep,
    togglePlaying,
    loadCustomScenario,
    clearImportError,
  } = useClusterStore()

  const activeScenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0]
  const currentStep = activeScenario.steps[stepIndex] ?? activeScenario.steps[0]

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
      {/* Top header bar */}
      <header className="pointer-events-none fixed inset-x-4 top-4 z-20 flex flex-wrap items-center justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-slate-800/90 bg-slate-950/80 px-4 py-2.5 backdrop-blur-xl shadow-2xl">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/25 to-indigo-500/25 border border-cyan-400/30 text-cyan-300">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-slate-100">
                K8s · GitOps 3D Visualizer
              </h1>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  mode === 'live'
                    ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-slate-900/90 text-slate-300'
                }`}
              >
                {mode === 'live' ? 'Live JSON Replay' : 'Vercel Simulation'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              드래그로 3D 회전 · 리소스 클릭으로 YAML 검사
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5">
          <div
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium backdrop-blur-xl ${
              GITOPS_BADGE[currentStep.gitOpsStatus] ?? GITOPS_BADGE.Synced
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>Argo CD: {currentStep.gitOpsStatus}</span>
          </div>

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
            className="flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-xl transition hover:border-cyan-400/60 hover:text-cyan-200 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>스냅샷 JSON 불러오기</span>
          </button>
        </div>
      </header>

      {importError && (
        <div className="fixed left-1/2 top-20 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/90 px-3.5 py-2 text-xs text-rose-200 backdrop-blur-xl">
          <span>{importError}</span>
          <button type="button" onClick={clearImportError} className="hover:text-white cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Left scenario selector */}
      <aside className="pointer-events-auto fixed left-4 top-22 z-20 hidden w-72 flex-col gap-2 rounded-2xl border border-slate-800/90 bg-slate-950/75 p-3 backdrop-blur-xl shadow-2xl lg:flex">
        <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          실습 시나리오
        </div>
        <div className="flex flex-col gap-1.5">
          {scenarios.map((scenario) => {
            const active = scenario.id === activeScenario.id
            return (
              <button
                key={scenario.id}
                type="button"
                onClick={() => setScenario(scenario.id)}
                className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                  active
                    ? 'border-cyan-400/50 bg-cyan-500/10'
                    : 'border-slate-800/80 bg-slate-900/40 hover:border-slate-700 hover:bg-slate-900/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">{scenario.title}</span>
                  <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-300">
                    {scenario.badge}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-400">{scenario.subtitle}</p>
              </button>
            )
          })}
        </div>

        {/* Edge legend */}
        <div className="mt-1 flex items-center justify-between border-t border-slate-800/80 pt-2.5 px-1 text-[10px] text-slate-400">
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-3 rounded-full bg-sky-400" /> GitOps
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-3 rounded-full bg-emerald-400" /> Traffic
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-3 rounded-full bg-indigo-400" /> Owns
          </span>
        </div>
      </aside>

      {/* Bottom timeline scrubber & step command */}
      <section className="pointer-events-auto fixed bottom-4 left-4 right-4 z-20 mx-auto max-w-3xl rounded-2xl border border-slate-800/90 bg-slate-950/85 p-3.5 backdrop-blur-xl shadow-2xl lg:left-80 lg:right-[23.5rem] lg:mx-0 lg:max-w-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
              STEP {stepIndex + 1}/{activeScenario.steps.length}
            </span>
            <h2 className="text-xs font-semibold text-slate-100 sm:text-sm">
              {currentStep.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={prevStep}
              disabled={stepIndex === 0}
              className="rounded-lg border border-slate-700/80 bg-slate-900 p-1.5 text-slate-200 transition hover:border-slate-500 disabled:opacity-35 cursor-pointer"
              title="이전 단계 (←)"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={togglePlaying}
              className="flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25 cursor-pointer"
              title="자동 재생/일시정지 (Space)"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? '일시정지' : '자동 재생'}</span>
            </button>
            <button
              type="button"
              onClick={nextStep}
              className="rounded-lg border border-slate-700/80 bg-slate-900 p-1.5 text-slate-200 transition hover:border-slate-500 cursor-pointer"
              title="다음 단계 (→)"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{currentStep.description}</p>

        {currentStep.command && (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1.5 font-mono text-[11px] text-emerald-300">
            <Terminal className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <code className="overflow-x-auto whitespace-nowrap">{currentStep.command}</code>
          </div>
        )}

        <div className="mt-2.5 flex gap-1.5">
          {activeScenario.steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(idx)}
              className={`h-1.5 flex-1 rounded-full transition cursor-pointer ${
                idx === stepIndex
                  ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                  : idx < stepIndex
                    ? 'bg-cyan-700/60'
                    : 'bg-slate-800 hover:bg-slate-700'
              }`}
              title={s.title}
            />
          ))}
        </div>
      </section>
    </>
  )
}
