import * as yaml from 'js-yaml'
import { create } from 'zustand'
import {
  STARTER_TEMPLATES,
  buildStarterTemplate,
  createDefaultManifest,
  parseManifestYaml,
  reconcileCluster,
  simulateCurlRequest,
  wireResourcesInYaml,
  type CurlTraceResult,
  type ManagedManifest,
  type SimResourceKind,
  type SimulationRuntime,
  type StarterTemplateId,
} from '../engine/k8sReconciler'
import type { ClusterNode } from '../types/topology'

export type TourKind = 'main' | 'empty'

const TOUR_STORAGE_KEYS: Record<TourKind, string> = {
  main: 'k8s-viz-tour-main-v1',
  empty: 'k8s-viz-tour-empty-v1',
}

export function hasSeenTour(kind: TourKind): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(TOUR_STORAGE_KEYS[kind]) === '1'
  } catch {
    return false
  }
}

export function markTourSeen(kind: TourKind): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TOUR_STORAGE_KEYS[kind], '1')
    }
  } catch {
    // Ignore storage errors in private browsing or restricted sandboxes.
  }
}

interface SimulationStoreState {
  templateId: StarterTemplateId
  sessionSeq: number
  manifests: ManagedManifest[]
  runtime: SimulationRuntime
  selectedNodeId: string | null
  wiringFromManifestId: string | null
  wireNotice: string | null
  events: string[]
  lastCurl: CurlTraceResult | null
  activeTour: TourKind | null
  tourStepIndex: number

  loadTemplate: (id: StarterTemplateId) => void
  importTemplateIntoCurrent: (id: StarterTemplateId) => void
  addResource: (kind: SimResourceKind) => void
  addRawManifest: (rawYaml: string, label?: string) => void
  importScenarioManifests: (nodes: ClusterNode[], scenarioTitle: string) => void
  removeManifest: (manifestId: string) => void
  applyManifestYaml: (manifestId: string, nextYaml: string) => void
  selectNode: (nodeId: string | null) => void
  startWiring: (manifestId: string) => void
  cancelWiring: () => void
  completeWiring: (targetManifestId: string) => void
  clearWireNotice: () => void
  toggleLoadSpike: () => void
  runCurlCheck: (path?: string) => void
  killPod: (podNodeId: string, controller?: string) => void
  saveGitBaseline: () => void
  runArgoSelfHeal: () => void
  openTour: (kind: TourKind) => void
  closeTour: (markSeen?: boolean) => void
  nextTourStep: (totalSteps: number) => void
  prevTourStep: () => void
}

function tsNow(): string {
  return new Date().toTimeString().slice(0, 8)
}

function appendLog(prev: string[], line: string): string[] {
  return [...prev.slice(-39), `${tsNow()} ${line}`]
}

const initialManifests = buildStarterTemplate('basic-web')

export const useSimulationStore = create<SimulationStoreState>((set, get) => ({
  templateId: 'basic-web',
  sessionSeq: 1,
  manifests: initialManifests,
  runtime: {
    loadLevel: 'normal',
    killedPodIds: [],
    healGeneration: 0,
  },
  selectedNodeId: 'm-tpl-dep',
  wiringFromManifestId: null,
  wireNotice: null,
  events: [
    `${tsNow()} cluster: "기본 웹앱" 템플릿이 로드되었습니다 (Ingress → Service → Deployment · 2 Pods).`,
  ],
  lastCurl: null,
  activeTour: null,
  tourStepIndex: 0,

  loadTemplate: (id) => {
    const nextManifests = buildStarterTemplate(id)
    const dep = nextManifests.find((m) => {
      const p = parseManifestYaml(m.yaml)
      return p.ok && p.kind === 'deployment'
    })
    const first = dep ?? nextManifests[0]
    set((s) => {
      let nextTour = s.activeTour
      let nextTourStep = s.tourStepIndex

      if (id === 'empty') {
        if (s.activeTour === 'main') {
          markTourSeen('main')
        }
        nextTour = !hasSeenTour('empty') ? 'empty' : null
        nextTourStep = 0
      } else if (s.activeTour === 'empty') {
        markTourSeen('empty')
        nextTour = null
        nextTourStep = 0
      }

      return {
        templateId: id,
        sessionSeq: s.sessionSeq + 1,
        manifests: nextManifests,
        runtime: { loadLevel: 'normal', killedPodIds: [], healGeneration: 0 },
        selectedNodeId: first ? `m-${first.id}` : null,
        wiringFromManifestId: null,
        wireNotice: null,
        lastCurl: null,
        activeTour: nextTour,
        tourStepIndex: nextTourStep,
        events: appendLog(
          s.events,
          `template: "${id}" 구성으로 초기화했습니다 (${nextManifests.length} manifests).`,
        ),
      }
    })
  },

  importTemplateIntoCurrent: (id) => {
    const nextManifests = buildStarterTemplate(id)
    const tplLabel = STARTER_TEMPLATES.find((t) => t.id === id)?.label ?? id
    const dep = nextManifests.find((m) => {
      const p = parseManifestYaml(m.yaml)
      return p.ok && p.kind === 'deployment'
    })
    const first = dep ?? nextManifests[0]
    set((s) => {
      if (s.activeTour === 'empty') {
        markTourSeen('empty')
      }
      return {
        sessionSeq: s.sessionSeq + 1,
        manifests: nextManifests,
        runtime: { loadLevel: 'normal', killedPodIds: [], healGeneration: 0 },
        selectedNodeId: first ? `m-${first.id}` : null,
        wiringFromManifestId: null,
        wireNotice: `"${tplLabel}" 구성을 현재 클러스터 작업 공간으로 가져왔습니다.`,
        lastCurl: null,
        activeTour: s.activeTour === 'empty' ? null : s.activeTour,
        tourStepIndex: s.activeTour === 'empty' ? 0 : s.tourStepIndex,
        events: appendLog(
          s.events,
          `import: "${tplLabel}" 구성을 현재 클러스터 작업 공간으로 불러왔습니다 (${nextManifests.length} manifests).`,
        ),
      }
    })
  },

  addResource: (kind) => {
    const state = get()
    const created = createDefaultManifest(kind, state.manifests)
    const parsed = parseManifestYaml(created.yaml)
    const label = parsed.ok ? `${parsed.rawKind} ${parsed.name}` : kind
    set((s) => ({
      manifests: [...s.manifests, created],
      selectedNodeId: `m-${created.id}`,
      wiringFromManifestId: null,
      wireNotice: null,
      tourStepIndex:
        s.activeTour === 'empty' && s.tourStepIndex === 0 ? 1 : s.tourStepIndex,
      events: appendLog(s.events, `kubectl apply: ${label} 리소스를 추가했습니다.`),
    }))
  },

  addRawManifest: (rawYaml, label) => {
    const state = get()
    const parsed = parseManifestYaml(rawYaml)
    if (!parsed.ok) return

    const existingNames = new Set<string>()
    for (const m of state.manifests) {
      const p = parseManifestYaml(m.yaml)
      if (p.ok && p.kind === parsed.kind) existingNames.add(p.name)
    }

    let finalYaml = rawYaml
    let finalName = parsed.name
    if (existingNames.has(parsed.name)) {
      let idx = 2
      while (existingNames.has(`${parsed.name}-${idx}`)) idx += 1
      finalName = `${parsed.name}-${idx}`
      const cloned = structuredClone(parsed.doc)
      cloned.metadata = { ...(cloned.metadata ?? {}), name: finalName }
      finalYaml = yaml.dump(cloned, { lineWidth: -1, noRefs: true })
    }

    const uid = `guide-${parsed.kind}-${Date.now().toString(36)}`
    const created: ManagedManifest = {
      id: uid,
      yaml: finalYaml,
    }

    set((s) => ({
      manifests: [...s.manifests, created],
      selectedNodeId: `m-${uid}`,
      wiringFromManifestId: null,
      wireNotice: `${label ?? parsed.rawKind} (${finalName})가 시뮬레이션에 추가되었습니다.`,
      events: appendLog(s.events, `guide import: ${parsed.rawKind} "${finalName}" 추가됨.`),
    }))
  },

  importScenarioManifests: (nodes, scenarioTitle) => {
    const allowedKinds = new Set([
      'ingress',
      'service',
      'deployment',
      'statefulset',
      'configmap',
      'secret',
      'pvc',
      'hpa',
      'argocd',
    ])
    const imported: ManagedManifest[] = []
    const seenIds = new Set<string>()

    for (const node of nodes) {
      if (!allowedKinds.has(node.kind)) continue
      const parsed = parseManifestYaml(node.yaml)
      if (!parsed.ok) continue
      const normalizedYaml = yaml.dump(parsed.doc, { lineWidth: -1, noRefs: true })
      const safeId = seenIds.has(node.id) ? `${node.id}-${imported.length}` : node.id
      seenIds.add(safeId)
      imported.push({
        id: safeId,
        yaml: normalizedYaml,
        gitBaselineYaml: normalizedYaml,
      })
    }

    if (imported.length === 0) return

    const dep = imported.find((m) => {
      const p = parseManifestYaml(m.yaml)
      return p.ok && p.kind === 'deployment'
    })
    const first = dep ?? imported[0]

    set((s) => ({
      sessionSeq: s.sessionSeq + 1,
      manifests: imported,
      runtime: { loadLevel: 'normal', killedPodIds: [], healGeneration: 0 },
      selectedNodeId: first ? `m-${first.id}` : null,
      wiringFromManifestId: null,
      wireNotice: `"${scenarioTitle}" 상태를 시뮬레이션으로 불러왔습니다.`,
      lastCurl: null,
      events: appendLog(s.events, `scenario import: "${scenarioTitle}" (${imported.length} manifests) 복제 완료.`),
    }))
  },

  removeManifest: (manifestId) => {
    set((s) => {
      const target = s.manifests.find((m) => m.id === manifestId)
      const parsed = target ? parseManifestYaml(target.yaml) : null
      const next = s.manifests.filter((m) => m.id !== manifestId)
      const nextSelected =
        s.selectedNodeId === `m-${manifestId}` ||
        s.selectedNodeId === `rs-${manifestId}` ||
        s.selectedNodeId === `git-${manifestId}` ||
        s.selectedNodeId === `err-${manifestId}` ||
        s.selectedNodeId?.startsWith(`pod-${manifestId}-`)
          ? next[0]
            ? `m-${next[0].id}`
            : null
          : s.selectedNodeId

      return {
        manifests: next,
        selectedNodeId: nextSelected,
        wiringFromManifestId:
          s.wiringFromManifestId === manifestId ? null : s.wiringFromManifestId,
        events: appendLog(
          s.events,
          `kubectl delete: ${parsed && parsed.ok ? `${parsed.rawKind}/${parsed.name}` : manifestId} 삭제됨.`,
        ),
      }
    })
  },

  applyManifestYaml: (manifestId, nextYaml) => {
    const parsed = parseManifestYaml(nextYaml)
    set((s) => ({
      manifests: s.manifests.map((m) =>
        m.id === manifestId ? { ...m, yaml: nextYaml } : m,
      ),
      wireNotice: null,
      events: appendLog(
        s.events,
        parsed.ok
          ? `yaml apply: ${parsed.rawKind}/${parsed.name} 설정이 재조정(Reconcile)되었습니다.`
          : `yaml error: 구문 오류가 감지되었습니다.`,
      ),
    }))
  },

  selectNode: (nodeId) => set({ selectedNodeId: nodeId }),

  startWiring: (manifestId) =>
    set({
      wiringFromManifestId: manifestId,
      wireNotice: '연결할 대상 리소스를 3D 공간 또는 좌측 목록에서 클릭하세요.',
    }),

  cancelWiring: () => set({ wiringFromManifestId: null, wireNotice: null }),

  completeWiring: (targetManifestId) => {
    const state = get()
    if (!state.wiringFromManifestId) return
    const source = state.manifests.find((m) => m.id === state.wiringFromManifestId)
    const target = state.manifests.find((m) => m.id === targetManifestId)
    if (!source || !target) {
      set({ wiringFromManifestId: null })
      return
    }

    const res = wireResourcesInYaml(source, target)
    if (!res.ok) {
      set((s) => ({
        wiringFromManifestId: null,
        wireNotice: res.reason,
        events: appendLog(s.events, `wire rejected: ${res.reason}`),
      }))
      return
    }

    set((s) => ({
      manifests: s.manifests.map((m) =>
        m.id === res.updatedManifestId ? { ...m, yaml: res.updatedYaml } : m,
      ),
      selectedNodeId: `m-${res.updatedManifestId}`,
      wiringFromManifestId: null,
      wireNotice: res.summary,
      events: appendLog(s.events, `wire: ${res.summary}`),
    }))
  },

  clearWireNotice: () => set({ wireNotice: null }),

  toggleLoadSpike: () => {
    set((s) => {
      const nextLevel = s.runtime.loadLevel === 'normal' ? 'spike' : 'normal'
      return {
        runtime: { ...s.runtime, loadLevel: nextLevel },
        events: appendLog(
          s.events,
          nextLevel === 'spike'
            ? 'loadgen: 동시 부하 급증 주입 (CPU 86% → HPA 반응 확인)'
            : 'loadgen: 트래픽 정상화 (CPU 24%)',
        ),
      }
    })
  },

  runCurlCheck: (path) => {
    const state = get()
    const reconciled = reconcileCluster(state.manifests, state.runtime)
    const trace = simulateCurlRequest(state.manifests, reconciled, path)
    set((s) => ({
      lastCurl: trace,
      events: appendLog(s.events, `curl http://${trace.host}${trace.path} -> ${trace.detail}`),
    }))
  },

  killPod: (podNodeId, controller) => {
    const seqAtKill = get().sessionSeq
    set((s) => ({
      runtime: {
        ...s.runtime,
        killedPodIds: s.runtime.killedPodIds.includes(podNodeId)
          ? s.runtime.killedPodIds
          : [...s.runtime.killedPodIds, podNodeId],
      },
      events: appendLog(
        s.events,
        controller
          ? `kubelet: ${podNodeId} 강제 종료됨 (${controller} 복구 대기 중...)`
          : `kubelet: 단독 Pod ${podNodeId} 종료됨 (상위 컨트롤러 없음)`,
      ),
    }))

    if (controller) {
      window.setTimeout(() => {
        const current = get()
        if (current.sessionSeq !== seqAtKill) return
        if (!current.runtime.killedPodIds.includes(podNodeId)) return
        set((s) => ({
          runtime: {
            ...s.runtime,
            killedPodIds: s.runtime.killedPodIds.filter((id) => id !== podNodeId),
            healGeneration: s.runtime.healGeneration + Number(controller === 'ReplicaSet'),
          },
          events: appendLog(
            s.events,
            `${controller}: 교체 Pod를 기동했습니다.`,
          ),
        }))
      }, 2200)
    }
  },

  saveGitBaseline: () => {
    set((s) => ({
      manifests: s.manifests.map((m) => ({ ...m, gitBaselineYaml: m.yaml })),
      wireNotice: '현재 클러스터 YAML 전체를 Git 기준선(HEAD)으로 저장했습니다.',
      events: appendLog(
        s.events,
        `git commit: 현재 ${s.manifests.length}개 매니페스트를 Git 기준선으로 커밋했습니다.`,
      ),
    }))
  },

  runArgoSelfHeal: () => {
    set((s) => {
      let restoredCount = 0
      const restored = s.manifests.map((m) => {
        if (m.gitBaselineYaml && m.gitBaselineYaml !== m.yaml) {
          restoredCount += 1
          return { ...m, yaml: m.gitBaselineYaml }
        }
        return m
      })
      return {
        manifests: restored,
        runtime: { ...s.runtime, killedPodIds: [] },
        wireNotice:
          restoredCount > 0
            ? `Argo CD Self-Heal: ${restoredCount}개 리소스를 Git 기준선으로 복구했습니다.`
            : '모든 리소스가 이미 Git 기준선과 일치합니다.',
        events: appendLog(
          s.events,
          `argocd-controller: selfHeal=true -> ${restoredCount}개 Drift 리소스 복원 완료.`,
        ),
      }
    })
  },

  openTour: (kind) => set({ activeTour: kind, tourStepIndex: 0 }),

  closeTour: (markSeen = true) => {
    const current = get().activeTour
    if (markSeen && current) {
      markTourSeen(current)
    }
    set({ activeTour: null, tourStepIndex: 0 })
  },

  nextTourStep: (totalSteps) => {
    const s = get()
    if (s.tourStepIndex + 1 >= totalSteps) {
      if (s.activeTour) markTourSeen(s.activeTour)
      set({ activeTour: null, tourStepIndex: 0 })
      return
    }
    set({ tourStepIndex: s.tourStepIndex + 1 })
  },

  prevTourStep: () =>
    set((s) => ({ tourStepIndex: Math.max(0, s.tourStepIndex - 1) })),
}))
