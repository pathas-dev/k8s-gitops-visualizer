import { dump, load } from 'js-yaml'
import { create } from 'zustand'
import { SCENARIOS } from '../data/scenarios'
import type {
  ClusterEdge,
  ClusterNode,
  ResourceKind,
  Scenario,
  ScenarioCategory,
  ScenarioStep,
} from '../types/topology'

export type AppView = 'learn' | 'simulation' | 'scenarios' | 'guide'
export type VisualizerMode = 'simulation' | 'live'
export type CategoryFilter = 'All' | ScenarioCategory
export type CameraPreset = 'iso' | 'top' | 'control' | 'workloads'
export type TopologyView = '3d' | '2d'
export type PlaybackSpeed = 0.75 | 1 | 1.5 | 2

export interface SceneLayers {
  gitops: boolean
  traffic: boolean
  owns: boolean
  reference: boolean
  labels: boolean
}

export interface SandboxOverride {
  nodes: ClusterNode[]
  edges: ClusterEdge[]
  eventLog: string[]
  gitOpsStatus: ScenarioStep['gitOpsStatus']
  note: string
}

interface ClusterStoreState {
  activeView: AppView
  guideResourceId: ResourceKind
  mode: VisualizerMode
  scenarios: Scenario[]
  scenarioId: string
  stepIndex: number
  selectedNodeId: string | null
  isPlaying: boolean
  playbackSpeed: PlaybackSpeed
  categoryFilter: CategoryFilter
  layers: SceneLayers
  topologyView: TopologyView
  cameraPreset: CameraPreset
  cameraNonce: number
  leftOpen: boolean
  rightOpen: boolean
  sandboxOverride: SandboxOverride | null
  importError: string | null

  setActiveView: (view: AppView) => void
  setGuideResourceId: (id: ResourceKind) => void
  openScenarioInTopology: (scenarioId: string) => void
  setMode: (mode: VisualizerMode) => void
  setScenario: (id: string) => void
  setStep: (index: number) => void
  nextStep: () => void
  prevStep: () => void
  selectNode: (id: string | null) => void
  togglePlaying: () => void
  setPlaying: (playing: boolean) => void
  cyclePlaybackSpeed: () => void
  setCategoryFilter: (cat: CategoryFilter) => void
  toggleLayer: (key: keyof SceneLayers) => void
  setTopologyView: (view: TopologyView) => void
  setCameraPreset: (preset: CameraPreset) => void
  setLeftOpen: (open: boolean) => void
  setRightOpen: (open: boolean) => void
  injectPodKill: (podId: string) => void
  injectScaleDrift: (deploymentId: string) => void
  triggerSelfHeal: () => void
  resetSandbox: () => void
  loadCustomScenario: (scenario: Scenario) => void
  clearImportError: () => void
}

const SPEED_CYCLE: PlaybackSpeed[] = [1, 1.5, 2, 0.75]
const initialScenario = SCENARIOS[0]

export const DOCKED_TOPOLOGY = '(min-width: 80rem)'
export const WIDE_TOPOLOGY = '(min-width: 90rem)'

export function isCompactTopology() {
  return typeof window !== 'undefined' && !window.matchMedia(DOCKED_TOPOLOGY).matches
}

const VIEW_HASH: Record<AppView, string> = {
  learn: '#learn',
  simulation: '#sim',
  scenarios: '#scenarios',
  guide: '#guide',
}

export function viewFromHash(hash: string): AppView {
  if (hash === '#topology' || hash === VIEW_HASH.scenarios) return 'scenarios'
  if (hash === VIEW_HASH.guide) return 'guide'
  if (hash === VIEW_HASH.simulation) return 'simulation'
  return 'learn'
}

function syncHashForView(view: AppView) {
  if (typeof window === 'undefined') return
  const nextHash = VIEW_HASH[view]
  if (window.location.hash !== nextHash) {
    window.history.replaceState(null, '', nextHash)
  }
}

function getActiveStep(state: Pick<ClusterStoreState, 'scenarios' | 'scenarioId' | 'stepIndex'>): ScenarioStep {
  const active = state.scenarios.find((s) => s.id === state.scenarioId) ?? state.scenarios[0]
  return active.steps[state.stepIndex] ?? active.steps[0]
}

function nowTimeStamp(): string {
  const now = new Date()
  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

function parseDesiredCount(replicas?: string): number {
  if (!replicas) return 2
  const parts = replicas.split('/').map((p) => Number.parseInt(p.replace(/[^0-9]/g, ''), 10))
  const second = parts[1]
  if (Number.isFinite(second) && second > 0) return second
  const first = parts[0]
  return Number.isFinite(first) && first > 0 ? first : 2
}

function findAvailablePodZ(nodes: ClusterNode[]): number {
  const existingZs = nodes
    .filter((n) => n.kind === 'pod' && n.position[0] >= 5.2)
    .map((n) => n.position[2])
  const candidates = [3.2, -3.9, 5.1, -5.5, 1.4, -1.8, 6.8, -7.2]
  for (const z of candidates) {
    if (existingZs.every((ez) => Math.abs(ez - z) >= 1.45)) {
      return z
    }
  }
  const maxZ = existingZs.length > 0 ? Math.max(...existingZs) : 2.0
  return Number((maxZ + 1.9).toFixed(2))
}

interface SliceEndpoint {
  addresses?: string[]
  targetRef?: { kind: string; name: string; namespace: string }
  conditions?: { ready?: boolean; serving?: boolean; terminating?: boolean }
}

function updateEndpointSlice(node: ClusterNode, update: (endpoints: SliceEndpoint[]) => SliceEndpoint[]): ClusterNode {
  try {
    const doc = load(node.yaml) as { endpoints?: SliceEndpoint[] } | null
    if (!Array.isArray(doc?.endpoints)) return node
    const endpoints = update(doc.endpoints)
    const ready = endpoints.filter(({ conditions }) => conditions?.ready !== false).length
    return {
      ...node,
      health: ready > 0 ? 'synced' : 'degraded',
      metrics: `${ready}/${endpoints.length} Ready`,
      yaml: dump({ ...doc, endpoints }, { noRefs: true, lineWidth: -1 }),
    }
  } catch {
    return node
  }
}

function markPodDeleting(yaml: string, deletionTimestamp: string): string {
  try {
    const doc = load(yaml) as { kind?: string; metadata?: Record<string, unknown> } | null
    if (doc?.kind !== 'Pod' || !doc.metadata) return yaml
    doc.metadata.deletionTimestamp = deletionTimestamp
    return dump(doc, { lineWidth: -1, noRefs: true })
  } catch {
    return yaml
  }
}

export const useClusterStore = create<ClusterStoreState>((set, get) => ({
  activeView: viewFromHash(typeof window === 'undefined' ? '' : window.location.hash),
  guideResourceId: 'deployment',
  mode: 'simulation',
  scenarios: SCENARIOS,
  scenarioId: initialScenario.id,
  stepIndex: 0,
  selectedNodeId: initialScenario.steps[0]?.nodes[0]?.id ?? null,
  isPlaying: false,
  playbackSpeed: 1,
  categoryFilter: 'All',
  layers: {
    gitops: true,
    traffic: true,
    owns: true,
    reference: true,
    labels: true,
  },
  topologyView: typeof window !== 'undefined' && window.matchMedia('(width < 40rem), (pointer: coarse)').matches ? '2d' : '3d',
  cameraPreset: 'iso',
  cameraNonce: 0,
  leftOpen: typeof window !== 'undefined' && window.matchMedia(WIDE_TOPOLOGY).matches,
  rightOpen: !isCompactTopology(),
  sandboxOverride: null,
  importError: null,

  setActiveView: (activeView) => {
    syncHashForView(activeView)
    set((s) => ({
      activeView,
      isPlaying: activeView === 'scenarios' && s.isPlaying,
      ...(s.activeView !== activeView && isCompactTopology() ? { leftOpen: false, rightOpen: false } : {}),
    }))
  },

  setGuideResourceId: (guideResourceId) => set({ guideResourceId }),

  openScenarioInTopology: (scenarioId) => {
    const found = get().scenarios.find((s) => s.id === scenarioId)
    syncHashForView('scenarios')
    if (!found) {
      set({ activeView: 'scenarios' })
      return
    }
    const firstStep = found.steps[0]
    set({
      activeView: 'scenarios',
      categoryFilter: 'All',
      scenarioId: found.id,
      stepIndex: 0,
      isPlaying: false,
      sandboxOverride: null,
      selectedNodeId: firstStep?.nodes[0]?.id ?? null,
      ...(isCompactTopology() ? { leftOpen: false, rightOpen: false } : {}),
    })
  },

  setMode: (mode) => set({ mode }),

  setScenario: (id) => {
    const found = get().scenarios.find((s) => s.id === id)
    if (!found) return
    const firstStep = found.steps[0]
    set({
      scenarioId: id,
      stepIndex: 0,
      isPlaying: false,
      sandboxOverride: null,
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
      sandboxOverride: null,
      selectedNodeId: stillExists ? currentSelected : (nextNodes[0]?.id ?? null),
    })
  },

  nextStep: () => {
    const active = get().scenarios.find((s) => s.id === get().scenarioId)
    if (!active) return
    const next = get().stepIndex + 1
    if (next >= active.steps.length) {
      set({ stepIndex: 0, isPlaying: false, sandboxOverride: null })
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

  cyclePlaybackSpeed: () =>
    set((s) => {
      const idx = SPEED_CYCLE.indexOf(s.playbackSpeed)
      return { playbackSpeed: SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length] }
    }),

  setCategoryFilter: (categoryFilter) => set({ categoryFilter }),

  toggleLayer: (key) =>
    set((s) => ({
      layers: {
        ...s.layers,
        [key]: !s.layers[key],
      },
    })),

  setTopologyView: (topologyView) => set({ topologyView }),

  setCameraPreset: (cameraPreset) =>
    set((s) => ({
      cameraPreset,
      cameraNonce: s.cameraNonce + 1,
    })),

  setLeftOpen: (leftOpen) =>
    set((s) => {
      return {
        leftOpen,
        rightOpen: leftOpen && isCompactTopology() ? false : s.rightOpen,
      }
    }),

  setRightOpen: (rightOpen) =>
    set((s) => {
      return {
        rightOpen,
        leftOpen: rightOpen && isCompactTopology() ? false : s.leftOpen,
      }
    }),

  injectPodKill: (podId) => {
    const state = get()
    const baseStep = getActiveStep(state)
    const sourceNodes = (state.sandboxOverride?.nodes ?? baseStep.nodes).map((n) => ({ ...n }))
    const sourceEdges = (state.sandboxOverride?.edges ?? baseStep.edges).map((e) => ({ ...e }))
    const sourceLog = [...(state.sandboxOverride?.eventLog ?? baseStep.eventLog)]

    const targetPod = sourceNodes.find((n) => n.id === podId && n.kind === 'pod')
    if (!targetPod || targetPod.health === 'terminating') return

    const ownerId = sourceEdges.find((e) => e.kind === 'owns' && e.to === podId)?.from
    const ownerDepId = sourceEdges.find((e) =>
      e.kind === 'owns' && e.to === ownerId && sourceNodes.some((n) => n.id === e.from && n.kind === 'deployment'),
    )?.from
    const siblingIds = new Set(sourceEdges.filter((e) => e.kind === 'owns' && e.from === ownerId).map((e) => e.to))

    const updatedNodes = sourceNodes.map((n) => {
      if (n.id === podId) {
        return {
          ...n,
          health: 'terminating' as const,
          metrics: 'SIGTERM',
          summary: '샌드박스에서 종료를 요청한 Pod입니다. 이 재생에서는 새 요청의 백엔드에서 제외됩니다.',
          yaml: markPodDeleting(n.yaml, new Date().toISOString()),
        }
      }
      return n
    })

    const readySiblings = updatedNodes.filter((n) =>
      siblingIds.has(n.id) && n.kind === 'pod' && (n.health === 'synced' || n.health === 'out-of-sync'),
    ).length
    const affectedServiceIds = new Set(sourceEdges.filter((e) => e.kind === 'traffic' && e.to === podId).map((e) => e.from))
    const affectedSliceIds = new Set(sourceEdges.filter((e) => e.kind === 'reference' && e.to === podId).map((e) => e.from))
    const updatedEdges = sourceEdges
      .filter((e) => !(e.kind === 'traffic' && e.to === podId))
      .map((e) => {
        if (e.to !== podId) return e
        if (e.kind === 'owns') return { ...e, active: false }
        if (e.kind === 'reference' && sourceNodes.some((n) => n.kind === 'endpointslice' && n.id === e.from)) {
          return { ...e, active: false, label: 'Terminating' }
        }
        return e
      })

    const finalNodes = updatedNodes.map((n) => {
      if (n.id === ownerId || n.id === ownerDepId) {
        const desired = parseDesiredCount(n.replicas)
        return {
          ...n,
          health: readySiblings < desired ? ('degraded' as const) : n.health,
          replicas: `${readySiblings}/${desired}`,
        }
      }
      if (n.kind === 'service' && affectedServiceIds.has(n.id)) {
        const ready = updatedEdges.filter((e) => e.kind === 'traffic' && e.from === n.id && e.active).length
        return { ...n, health: ready ? n.health : ('degraded' as const), metrics: `${ready} Endpoints` }
      }
      if (n.kind === 'endpointslice' && affectedSliceIds.has(n.id)) {
        return updateEndpointSlice(n, (endpoints) => endpoints.map((endpoint) => endpoint.targetRef?.name === targetPod.name
          ? { ...endpoint, conditions: { ready: false, serving: false, terminating: true } }
          : endpoint))
      }
      return n
    })

    const ts = nowTimeStamp()
    set({
      isPlaying: false,
      sandboxOverride: {
        nodes: finalNodes,
        edges: updatedEdges,
        gitOpsStatus: 'Degraded',
        note: `${targetPod.name} 장애 주입됨`,
        eventLog: [
          ...sourceLog,
          `${ts} kubelet: Killing pod ${targetPod.name} (sandbox fault)`,
          `${ts} endpoints/${targetPod.namespace}: removed ${targetPod.name} from active backend`,
        ],
      },
    })
  },

  injectScaleDrift: (deploymentId) => {
    const state = get()
    const baseStep = getActiveStep(state)
    const sourceNodes = (state.sandboxOverride?.nodes ?? baseStep.nodes).map((n) => ({ ...n }))
    const sourceEdges = (state.sandboxOverride?.edges ?? baseStep.edges).map((e) => ({ ...e }))
    const sourceLog = [...(state.sandboxOverride?.eventLog ?? baseStep.eventLog)]

    const targetDep = sourceNodes.find((n) => n.id === deploymentId && n.kind === 'deployment')
    if (!targetDep) return

    const matchingRs = sourceNodes.find((n) =>
      n.kind === 'replicaset' && sourceEdges.some((e) => e.kind === 'owns' && e.from === targetDep.id && e.to === n.id),
    )
    const siblingIds = new Set(sourceEdges.filter((e) => e.kind === 'owns' && e.from === matchingRs?.id).map((e) => e.to))
    const currentPods = sourceNodes.filter((n) =>
      n.kind === 'pod' && siblingIds.has(n.id) && n.health !== 'terminating',
    )
    const matchingServices = sourceNodes.filter((n) =>
      n.kind === 'service' && sourceEdges.some((e) => e.kind === 'traffic' && e.from === n.id && siblingIds.has(e.to)),
    )
    const nextCount = currentPods.length + 1
    const baseDesired = parseDesiredCount(targetDep.replicas)
    const driftIndex = sourceNodes.filter((n) => n.id.startsWith('pod-drift-')).length + 1
    const driftId = `pod-drift-${driftIndex}`
    const suffix = Math.random().toString(36).slice(2, 7)
    const driftName = `${targetDep.name.replace(/\s+\(.*\)$/, '')}-drift-${suffix}`
    const z = findAvailablePodZ(sourceNodes)
    const tag = targetDep.imageTag ?? 'v1.4.2'

    const driftPod: ClusterNode = {
      id: driftId,
      name: driftName,
      kind: 'pod',
      namespace: targetDep.namespace,
      position: [6.5, 0.5, z],
      health: 'out-of-sync',
      imageTag: tag,
      metrics: 'Drift +1',
      summary: 'Git 선언 없이 샌드박스 수동 스케일로 추가된 Drift Pod입니다. Argo CD selfHeal 복구 대상입니다.',
      yaml: `apiVersion: v1\nkind: Pod\nmetadata:\n  name: ${driftName}\n  namespace: ${targetDep.namespace}\nspec:\n  nodeName: k3d-agent-${driftIndex % 2}\n  containers:\n    - name: web\n      image: ghcr.io/demo/web-echo:${tag}\nstatus:\n  phase: Running\n  conditions:\n    - type: Ready\n      status: "True"`,
      upstreams: currentPods[0]?.upstreams,
    }

    const updatedNodes = sourceNodes.map((n) => {
      if (n.id === targetDep.id) {
        return {
          ...n,
          health: 'out-of-sync' as const,
          replicas: `${nextCount}/${baseDesired} (Drift)`,
        }
      }
      if (matchingRs && n.id === matchingRs.id) {
        return {
          ...n,
          health: 'out-of-sync' as const,
          replicas: `${nextCount}/${nextCount}`,
        }
      }
      if (n.id === 'argocd-ctrl') {
        return {
          ...n,
          health: 'out-of-sync' as const,
          metrics: `Diff ${baseDesired} != ${nextCount}`,
        }
      }
      return n
    })

    updatedNodes.push(driftPod)

    const updatedEdges = [...sourceEdges]
    if (matchingRs) {
      updatedEdges.push({
        id: `e-${matchingRs.id}-${driftId}`,
        from: matchingRs.id,
        to: driftId,
        kind: 'owns',
        active: true,
      })
    }
    for (const matchingSvc of matchingServices) {
      updatedEdges.push({
        id: `e-${matchingSvc.id}-${driftId}`,
        from: matchingSvc.id,
        to: driftId,
        kind: 'traffic',
        active: true,
      })
      const sliceIndex = updatedNodes.findIndex((n) => n.kind === 'endpointslice' && sourceEdges.some((edge) =>
        edge.kind === 'reference' && edge.from === matchingSvc.id && edge.to === n.id,
      ))
      if (sliceIndex >= 0) {
        const slice = updatedNodes[sliceIndex]
        updatedNodes[sliceIndex] = updateEndpointSlice(slice, (endpoints) => [...endpoints, {
          addresses: [`198.51.100.${(driftIndex - 1) % 254 + 1}`],
          targetRef: { kind: 'Pod', name: driftName, namespace: driftPod.namespace },
          conditions: { ready: true, serving: true, terminating: false },
        }])
        updatedEdges.push({ id: `e-${slice.id}-${driftId}`, from: slice.id, to: driftId, kind: 'reference', active: true, label: 'Ready' })
      }
    }

    const ts = nowTimeStamp()
    set({
      isPlaying: false,
      selectedNodeId: driftId,
      sandboxOverride: {
        nodes: updatedNodes,
        edges: updatedEdges,
        gitOpsStatus: 'OutOfSync',
        note: `${targetDep.name} 수동 스케일 Drift (+1)`,
        eventLog: [
          ...sourceLog,
          `${ts} kubectl: deployment/${targetDep.name} scaled to ${nextCount} (manual drift)`,
          `${ts} argocd-controller: Diff detected (Git=${baseDesired}, Live=${nextCount}) -> OutOfSync`,
        ],
      },
    })
  },

  triggerSelfHeal: () => {
    const state = get()
    const baseStep = getActiveStep(state)
    const ts = nowTimeStamp()
    const prevSelectedExists = baseStep.nodes.some((n) => n.id === state.selectedNodeId)

    set({
      selectedNodeId: prevSelectedExists ? state.selectedNodeId : (baseStep.nodes[0]?.id ?? null),
      sandboxOverride: {
        nodes: baseStep.nodes.map((n) => ({ ...n })),
        edges: baseStep.edges.map((e) => ({ ...e })),
        gitOpsStatus: baseStep.gitOpsStatus,
        note: 'Argo CD Self-Heal 복구 완료',
        eventLog: [
          ...baseStep.eventLog,
          `${ts} argocd-controller: selfHeal=true -> reconciled ${baseStep.nodes.length} resources to Git state`,
        ],
      },
    })
  },

  resetSandbox: () => {
    const baseStep = getActiveStep(get())
    const currentSelected = get().selectedNodeId
    const stillExists = baseStep.nodes.some((n) => n.id === currentSelected)
    set({
      sandboxOverride: null,
      selectedNodeId: stillExists ? currentSelected : (baseStep.nodes[0]?.id ?? null),
    })
  },

  loadCustomScenario: (scenario) => {
    if (!scenario?.id || !Array.isArray(scenario.steps) || scenario.steps.length === 0) {
      set({ importError: '올바른 시나리오 JSON 형식이 아닙니다 (id, steps 배열 필요).' })
      return
    }
    const normalized: Scenario = {
      ...scenario,
      category: scenario.category ?? 'Live',
      difficulty: scenario.difficulty ?? 'Intermediate',
    }
    const existing = get().scenarios.filter((s) => s.id !== normalized.id)
    syncHashForView('scenarios')
    set({
      activeView: 'scenarios',
      scenarios: [...existing, normalized],
      scenarioId: normalized.id,
      stepIndex: 0,
      categoryFilter: 'All',
      mode: 'live',
      isPlaying: false,
      sandboxOverride: null,
      importError: null,
      selectedNodeId: normalized.steps[0]?.nodes[0]?.id ?? null,
    })
  },

  clearImportError: () => set({ importError: null }),
}))
