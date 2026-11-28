import { create } from 'zustand'
import { SCENARIOS } from '../data/scenarios'
import type { Scenario } from '../types/topology'

export type VisualizerMode = 'simulation' | 'live'

interface ClusterStoreState {
  mode: VisualizerMode
  scenarios: Scenario[]
  scenarioId: string
  stepIndex: number
  selectedNodeId: string | null
  isPlaying: boolean
  importError: string | null
  setMode: (mode: VisualizerMode) => void
  setScenario: (id: string) => void
  setStep: (index: number) => void
  nextStep: () => void
  prevStep: () => void
  selectNode: (id: string | null) => void
  togglePlaying: () => void
  setPlaying: (playing: boolean) => void
  loadCustomScenario: (scenario: Scenario) => void
  clearImportError: () => void
}

const initialScenario = SCENARIOS[0]

export const useClusterStore = create<ClusterStoreState>((set, get) => ({
  mode: 'simulation',
  scenarios: SCENARIOS,
  scenarioId: initialScenario.id,
  stepIndex: 0,
  selectedNodeId: initialScenario.steps[0]?.nodes[0]?.id ?? null,
  isPlaying: false,
  importError: null,

  setMode: (mode) => set({ mode }),

  setScenario: (id) => {
    const found = get().scenarios.find((s) => s.id === id)
    if (!found) return
    const firstStep = found.steps[0]
    set({
      scenarioId: id,
      stepIndex: 0,
      isPlaying: false,
      selectedNodeId: firstStep?.nodes[0]?.id ?? null,
    })
  },

  setStep: (index) => {
    const active = get().scenarios.find((s) => s.id === get().scenarioId)
    if (!active || active.steps.length === 0) return
    const clamped = Math.max(0, Math.min(index, active.steps.length - 1))
    const nextNodes = active.steps[clamped].nodes
    const currentSelected = get().selectedNodeId
    const stillExists = nextNodes.some((n) => n.id === currentSelected)
    set({
      stepIndex: clamped,
      selectedNodeId: stillExists ? currentSelected : (nextNodes[0]?.id ?? null),
    })
  },

  nextStep: () => {
    const active = get().scenarios.find((s) => s.id === get().scenarioId)
    if (!active) return
    const next = get().stepIndex + 1
    if (next >= active.steps.length) {
      set({ stepIndex: 0, isPlaying: false })
    } else {
      get().setStep(next)
    }
  },

  prevStep: () => {
    const prev = Math.max(0, get().stepIndex - 1)
    get().setStep(prev)
  },

  selectNode: (id) => set({ selectedNodeId: id }),

  togglePlaying: () => set((s) => ({ isPlaying: !s.isPlaying })),

  setPlaying: (playing) => set({ isPlaying: playing }),

  loadCustomScenario: (scenario) => {
    if (!scenario?.id || !Array.isArray(scenario.steps) || scenario.steps.length === 0) {
      set({ importError: '올바른 시나리오 JSON 형식이 아닙니다 (id, steps 배열 필요).' })
      return
    }
    const existing = get().scenarios.filter((s) => s.id !== scenario.id)
    set({
      scenarios: [...existing, scenario],
      scenarioId: scenario.id,
      stepIndex: 0,
      mode: 'live',
      isPlaying: false,
      importError: null,
      selectedNodeId: scenario.steps[0]?.nodes[0]?.id ?? null,
    })
  },

  clearImportError: () => set({ importError: null }),
}))
