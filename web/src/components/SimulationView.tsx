import { RequestTrace } from './RequestTrace'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  GitBranch,
  Link2,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Trash2,
  X,
  ZapOff,
} from 'lucide-react'
import {
  STARTER_TEMPLATES,
  exportMultiDocumentYaml,
  parseManifestYaml,
  reconcileCluster,
  type SimResourceKind,
} from '../engine/k8sReconciler'
import { isCompactTopology, useClusterStore } from '../store/useClusterStore'
import { useSimulationStore } from '../store/useSimulationStore'
import type { ResourceHealth } from '../types/topology'
import { ClusterTopology } from './ClusterTopology'
import { SimulationTour } from './SimulationTour'
import { YamlCode } from './YamlCode'
import { YamlEditor } from './YamlEditor'

const PALETTE_ITEMS: Array<{ kind: SimResourceKind; label: string; accent: string; hint: string }> = [
  { kind: 'ingress', label: 'Ingress', accent: '#6ca88e', hint: '외부 도메인·경로 라우팅 규칙 (실제 처리는 Ingress Controller)' },
  { kind: 'service', label: 'Service', accent: '#6ca88e', hint: 'Pod 앞 고정 내부 주소·로드밸런서 (Docker 네트워크 역할)' },
  { kind: 'deployment', label: 'Deploy', accent: '#b3a188', hint: '웹·API 같은 무상태 앱 배포 · 자가치유 · 롤링 업데이트' },
  { kind: 'statefulset', label: 'StatefulSet', accent: '#b3a188', hint: 'DB처럼 재시작 후에도 Pod 이름과 볼륨을 유지하는 워크로드' },
  { kind: 'configmap', label: 'ConfigMap', accent: '#b3a188', hint: '포트·로그 레벨 등 일반 환경 설정 키-값 저장소' },
  { kind: 'secret', label: 'Secret', accent: '#a996c1', hint: 'DB 비밀번호·API 키 등 민감 정보 보관 (Base64 인코딩)' },
  { kind: 'pvc', label: 'PVC', accent: '#a996c1', hint: 'DB 등이 Pod 교체 후에도 유지할 영속 저장 공간 요청' },
  { kind: 'hpa', label: 'HPA', accent: '#c89f5d', hint: 'CPU 등 부하에 따라 Deployment 복제본 수를 자동 증감' },
  { kind: 'pod', label: 'Pod', accent: '#6ca88e', hint: '컨테이너를 감싸 고유 IP를 부여하는 최소 실행 단위' },
  { kind: 'argocd', label: 'Argo CD', accent: '#7ca4cc', hint: 'Git 선언과 클러스터 상태를 자동 동기화하는 GitOps 컨트롤러' },
]

const HEALTH_STYLE: Record<ResourceHealth, { label: string; dot: string; cls: string }> = {
  synced: {
    label: 'Synced · Healthy',
    dot: '#6ca88e',
    cls: 'border-[#6ca88e]/35 bg-[#6ca88e]/10 text-[var(--ink-green-soft)]',
  },
  syncing: {
    label: 'Syncing',
    dot: '#7ca4cc',
    cls: 'border-[#7ca4cc]/35 bg-[#7ca4cc]/10 text-[var(--ink-blue-soft)]',
  },
  'out-of-sync': {
    label: 'OutOfSync (Drift)',
    dot: '#c89f5d',
    cls: 'border-[#c89f5d]/35 bg-[#c89f5d]/10 text-[var(--ink-amber-soft)]',
  },
  degraded: {
    label: 'Degraded',
    dot: '#c97074',
    cls: 'border-[#c97074]/35 bg-[#c97074]/10 text-[var(--ink-red-soft)]',
  },
  terminating: {
    label: 'Terminating',
    dot: '#a66d74',
    cls: 'border-[#a66d74]/35 bg-[#a66d74]/10 text-[var(--ink-rose)]',
  },
}

export function SimulationView({ lightTheme }: { lightTheme: boolean }) {
  const dockRef = useRef<HTMLElement>(null)
  const { leftOpen, rightOpen, setLeftOpen, setRightOpen } = useClusterStore()

  const {
    templateId,
    manifests,
    runtime,
    selectedNodeId,
    wiringFromManifestId,
    wireNotice,
    events,
    lastCurl,
    loadTemplate,
    importTemplateIntoCurrent,
    addResource,
    removeManifest,
    applyManifestYaml,
    selectNode,
    startWiring,
    cancelWiring,
    completeWiring,
    clearWireNotice,
    toggleLoadSpike,
    runCurlCheck,
    killPod,
    saveGitBaseline,
    runArgoSelfHeal,
  } = useSimulationStore()

  const reconciled = useMemo(
    () => reconcileCluster(manifests, runtime),
    [manifests, runtime],
  )

  const selectedNode =
    reconciled.nodes.find((n) => n.id === selectedNodeId) ?? reconciled.nodes[0] ?? null

  const activeManifestId = selectedNode
    ? reconciled.nodeToManifestId[selectedNode.id]
    : undefined

  const activeManifest = activeManifestId
    ? manifests.find((m) => m.id === activeManifestId) ?? null
    : null

  const isGeneratedDerivedNode =
    selectedNode?.kind === 'replicaset' ||
    selectedNode?.kind === 'git' ||
    (selectedNode?.kind === 'pod' && Boolean(reconciled.podToControllerManifestId[selectedNode.id]))

  const controllerManifestId =
    selectedNode?.kind === 'pod'
      ? reconciled.podToControllerManifestId[selectedNode.id]
      : selectedNode?.kind === 'replicaset'
        ? activeManifestId
        : undefined
  const controller = reconciled.nodes.find((node) => node.id === `m-${controllerManifestId}`)
  const controllerKind = controller?.kind === 'statefulset' ? 'StatefulSet' : 'Deployment'

  const [draftYaml, setDraftYaml] = useState(activeManifest?.yaml ?? '')
  const [bundleCopied, setBundleCopied] = useState(false)
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null)
  const [requestPath, setRequestPath] = useState('/')
  const [experimentToolsOpen, setExperimentToolsOpen] = useState(false)
  const hasProxyRoutes = reconciled.nodes.some((node) => node.upstreams?.some(({ pathPrefix }) => pathPrefix))

  useEffect(() => {
    setDraftYaml(activeManifest?.yaml ?? '')
  }, [activeManifest?.id, activeManifest?.yaml])

  const liveParse = useMemo(
    () => (activeManifest ? parseManifestYaml(draftYaml) : null),
    [activeManifest, draftYaml],
  )

  const isDirty = Boolean(activeManifest && draftYaml !== activeManifest.yaml)

  const handleCanvasSelect = (nodeId: string | null) => {
    if (wiringFromManifestId) {
      if (!nodeId) {
        cancelWiring()
        return
      }
      const targetManifestId =
        reconciled.nodeToManifestId[nodeId] ??
        reconciled.podToControllerManifestId[nodeId]
      if (targetManifestId) {
        completeWiring(targetManifestId)
      }
      return
    }
    selectNode(nodeId)
    if (nodeId && isCompactTopology()) setRightOpen(true)
  }

  const handleStartWiring = (manifestId: string) => {
    startWiring(manifestId)
    if (isCompactTopology()) {
      setLeftOpen(false)
      setRightOpen(false)
    }
  }

  const handleApplyYaml = () => {
    if (!activeManifest) return
    if (liveParse && !liveParse.ok) return
    applyManifestYaml(activeManifest.id, draftYaml)
  }

  const handleCopyAllYaml = async () => {
    const bundle = exportMultiDocumentYaml(manifests)
    if (!bundle) return
    await navigator.clipboard.writeText(bundle)
    setBundleCopied(true)
    setTimeout(() => setBundleCopied(false), 1500)
  }

  const handleDownloadAllYaml = () => {
    const bundle = exportMultiDocumentYaml(manifests)
    if (!bundle) return
    const filename = `k8s-sim-${templateId === 'empty' && manifests.length > 0 ? 'custom' : templateId}.yaml`
    const blob = new Blob([bundle], { type: 'application/yaml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
    setDownloadedFile(filename)
  }

  const canvasViewportClass = `fixed inset-x-0 bottom-0 top-[var(--app-header-height)] ${
    leftOpen ? 'xl:left-[18.5rem]' : 'xl:left-0'
  } ${rightOpen ? 'xl:right-[24rem]' : 'xl:right-0'}`

  const dockDesktopBounds = `${leftOpen ? 'xl:left-[19.5rem]' : 'xl:left-4'} ${
    rightOpen ? 'xl:right-[25rem]' : 'xl:right-4'
  }`

  const wiringSourceParsed = useMemo(() => {
    if (!wiringFromManifestId) return null
    const m = manifests.find((x) => x.id === wiringFromManifestId)
    if (!m) return null
    const p = parseManifestYaml(m.yaml)
    return p.ok ? `${p.rawKind} (${p.name})` : m.id
  }, [wiringFromManifestId, manifests])

  const hasHpa = manifests.some((m) => {
    const p = parseManifestYaml(m.yaml)
    return p.ok && p.kind === 'hpa'
  })

  const hasArgoApp = manifests.some((m) => {
    const p = parseManifestYaml(m.yaml)
    return p.ok && p.kind === 'argocd'
  })

  const applyCommand = downloadedFile ? `kubectl --context k3d-k8s-gitops-lab apply -f ~/Downloads/${downloadedFile}` : null

  return (
    <>
      <div className={canvasViewportClass} data-tour="sim-canvas">
        <ClusterTopology
          lightTheme={lightTheme}
          nodes={reconciled.nodes}
          edges={reconciled.edges}
          selectedNodeId={selectedNode?.id ?? null}
          onSelectNode={handleCanvasSelect}
          dockRef={dockRef}
        />

        {/* Empty State Helper */}
        {manifests.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="rail-surface pointer-events-auto max-w-sm rounded-lg border border-[var(--border-hairline)] p-5 text-center shadow-2xl">
              <p className="font-display text-[15px] font-semibold text-[var(--ink-primary)]">
                빈 클러스터가 준비되었습니다
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                좌측 팔레트에서 Ingress, Service, Deployment 등을 추가해 직접 연결하거나 기본 웹앱 구성을 바로 불러와 수정할 수 있습니다.
              </p>
              <button
                type="button"
                data-tour="empty-import-basic"
                onClick={() => importTemplateIntoCurrent('basic-web')}
                className="mt-3.5 rounded-md border border-[#7ca4cc]/40 bg-[#7ca4cc]/12 px-3.5 py-2 text-xs font-medium text-[var(--ink-blue-soft)] transition hover:bg-[#7ca4cc]/22 cursor-pointer"
              >
                기본 웹앱 불러오기
              </button>
            </div>
          </div>
        )}

        {/* Active Wiring Mode Banner */}
        {wiringFromManifestId && (
          <div className="fixed left-1/2 top-[calc(var(--app-header-height)+0.75rem)] z-40 flex -translate-x-1/2 items-center gap-2.5 rounded-md border border-[#7ca4cc]/45 bg-[var(--bg-label-active)]/95 px-3.5 py-2 text-[12.5px] text-[var(--ink-blue-strong)] backdrop-blur-md shadow-xl">
            <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--ink-blue)]" />
            <span>
              <strong>{wiringSourceParsed}</strong> → 토폴로지 또는 좌측 목록에서 연결할 리소스를 선택하세요
            </span>
            <button
              type="button"
              onClick={cancelWiring}
              className="rounded border border-[#7ca4cc]/35 px-2 py-0.5 text-xs hover:bg-[#7ca4cc]/20 cursor-pointer"
            >
              취소
            </button>
          </div>
        )}

        {/* Wire / Action Notice Banner */}
        {!wiringFromManifestId && wireNotice && (
          <div className="fixed left-1/2 top-[calc(var(--app-header-height)+0.75rem)] z-40 flex max-w-lg -translate-x-1/2 items-center gap-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)]/95 px-3.5 py-2 text-[12.5px] text-[var(--ink-primary)] backdrop-blur-md shadow-xl">
            <span className="truncate">{wireNotice}</span>
            <button
              type="button"
              onClick={clearWireNotice}
              className="shrink-0 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Left Builder & Palette Rail */}
      {leftOpen && (
        <div
          className="fixed inset-0 top-[var(--app-header-height)] z-[26] bg-black/50 xl:hidden"
          onClick={() => setLeftOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="left-topology-panel"
        inert={!leftOpen}
        className={`rail-surface fixed bottom-0 left-0 top-[var(--app-header-height)] z-[28] flex w-[18.5rem] flex-col border-r border-[var(--border-hairline)] transition-transform duration-200 ${
          leftOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Starter Templates */}
        <div className="border-b border-[var(--border-hairline)] px-3.5 py-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Starter Templates
            </span>
            <button
              type="button"
              onClick={() => setLeftOpen(false)}
              data-close-drawer
              className="grid size-8 cursor-pointer place-items-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] xl:hidden"
              aria-label="좌측 패널 닫기"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {STARTER_TEMPLATES.map((tpl) => {
              const active = tpl.id === templateId
              const hasArgoApp = manifests.some((m) => {
    const p = parseManifestYaml(m.yaml)
    return p.ok && p.kind === 'argocd'
  })

  const applyCommand = downloadedFile ? `kubectl --context k3d-k8s-gitops-lab apply -f ~/Downloads/${downloadedFile}` : null

  return (
                <button
                  key={tpl.id}
                  type="button"
                  data-tour={tpl.id === 'empty' ? 'tpl-empty' : undefined}
                  onClick={() => loadTemplate(tpl.id)}
                  title={tpl.description}
                  className={`flex items-center justify-between gap-1.5 rounded border px-2.5 py-1.5 text-left text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'border-white/25 bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span className="truncate">{tpl.label}</span>
                  {active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#7ca4cc]" />}
                </button>
              )
            })}
          </div>
        </div>

        {/* Add Resource Palette */}
        <div data-tour="sim-palette" className="border-b border-[var(--border-hairline)] px-3.5 py-3">
          <div className="font-mono-tech mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            리소스 추가
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PALETTE_ITEMS.map((item) => (
              <button
                key={item.kind}
                type="button"
                title={item.hint}
                onClick={() => addResource(item.kind)}
                className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" style={{ color: item.accent }} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Active Manifests List */}
        <div data-tour="sim-manifest-list" className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-3.5 py-2.5">
            <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Cluster Manifests ({manifests.length})
            </span>
            <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
              선택 / 연결
            </span>
          </div>

          <div className="hud-scroll min-h-0 flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto">
            {manifests.map((m) => {
              const parsed = parseManifestYaml(m.yaml)
              const nodeId = parsed.ok ? `m-${m.id}` : `err-${m.id}`
              const matchedNode = reconciled.nodes.find((n) => n.id === nodeId)
              const health = matchedNode?.health ?? 'degraded'
              const isSelected = activeManifestId === m.id
              const isWiringSource = wiringFromManifestId === m.id

              const hasArgoApp = manifests.some((m) => {
    const p = parseManifestYaml(m.yaml)
    return p.ok && p.kind === 'argocd'
  })

  const applyCommand = downloadedFile ? `kubectl --context k3d-k8s-gitops-lab apply -f ~/Downloads/${downloadedFile}` : null

  return (
                <div
                  key={m.id}
                  className={`relative flex items-center justify-between gap-2 px-3.5 transition ${
                    isWiringSource
                      ? 'bg-[#7ca4cc]/12'
                      : isSelected
                        ? 'bg-[var(--bg-elevated)]/85'
                        : 'hover:bg-[var(--bg-elevated)]/45'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute inset-y-0 left-0 w-0.5 bg-[#7ca4cc]" />
                  )}
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    className="min-w-0 flex-1 cursor-pointer py-2.5 text-left"
                    onClick={() => handleCanvasSelect(nodeId)}
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: HEALTH_STYLE[health].dot }}
                      />
                      <span className="font-mono-tech text-[10.5px] uppercase text-[var(--ink-muted)]">
                        {parsed.ok ? parsed.rawKind : 'YAML Error'}
                      </span>
                    </span>
                    <span className="block truncate text-[13px] font-medium text-[var(--ink-primary)]">
                      {parsed.ok ? parsed.name : m.id}
                    </span>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (wiringFromManifestId === m.id) cancelWiring()
                        else handleStartWiring(m.id)
                      }}
                      title="다른 리소스와 연결"
                      className={`rounded p-1 transition cursor-pointer ${
                        isWiringSource
                          ? 'bg-[#7ca4cc]/20 text-[var(--ink-blue-soft)]'
                          : 'text-[var(--ink-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-blue-soft)]'
                      }`}
                    >
                      <Link2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeManifest(m.id)}
                      title="리소스 삭제"
                      className="rounded p-1 text-[var(--ink-muted)] transition hover:bg-[#c97074]/15 hover:text-[var(--ink-red-soft)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Live Diagnostics Footer */}
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-well)] px-3.5 py-2.5">
          {reconciled.diagnostics.length === 0 ? (
            <div className="flex items-center gap-1.5 text-xs text-[var(--ink-green-soft)]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--ink-green)]" />
              <span>모든 리소스 연결 및 YAML 상태 정상</span>
            </div>
          ) : (
            <div className="hud-scroll max-h-24 space-y-1.5 overflow-y-auto">
              {reconciled.diagnostics.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => d.nodeId && handleCanvasSelect(d.nodeId)}
                  className="flex w-full items-start gap-1.5 text-left text-xs leading-relaxed text-[var(--ink-amber-soft)] hover:underline cursor-pointer"
                >
                  <AlertTriangle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    style={{
                      color: d.severity === 'error' ? '#c97074' : '#c89f5d',
                    }}
                  />
                  <span>{d.message}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* Bottom Live Experiment & Console Dock */}
      <section
        ref={dockRef}
        data-tour="sim-dock"
        className={`rail-surface hud-scroll fixed bottom-3 left-3 right-3 z-20 mx-auto max-w-4xl rounded-lg border border-[var(--border-hairline)] p-3 shadow-2xl transition-all duration-200 max-xl:max-h-[40dvh] max-xl:overflow-y-auto ${dockDesktopBounds}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {hasProxyRoutes && (
              <select
                aria-label="요청 경로"
                value={requestPath}
                onChange={(event) => setRequestPath(event.target.value)}
                className="font-mono-tech min-w-0 cursor-pointer rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-1 text-xs text-[var(--ink-primary)]"
              >
                <option value="/">/</option>
                <option value="/api/items">/api/items</option>
              </select>
            )}
            <button
              type="button"
              onClick={() => runCurlCheck(hasProxyRoutes ? requestPath : '/')}
              className="flex h-11 items-center gap-1.5 rounded border border-[#6ca88e]/40 bg-[#6ca88e]/12 px-3 text-xs font-medium text-[var(--ink-green-soft)] transition hover:bg-[#6ca88e]/22 cursor-pointer sm:h-8"
            >
              <Send className="h-3.5 w-3.5" />
              <span>요청 보내기 (curl)</span>
            </button>
          </div>

          <button
            type="button"
            aria-controls="sim-experiment-tools"
            aria-expanded={experimentToolsOpen}
            onClick={() => setExperimentToolsOpen(!experimentToolsOpen)}
            className="min-h-11 cursor-pointer rounded border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--ink-secondary)] sm:hidden"
          >
            실험 도구
          </button>
          <div id="sim-experiment-tools" className={`flex-wrap items-center gap-1.5 sm:flex ${experimentToolsOpen ? 'flex' : 'hidden'}`}>
            <button
              type="button"
              onClick={toggleLoadSpike}
              className={`flex h-8 items-center gap-1.5 rounded border px-3 text-xs font-medium transition cursor-pointer ${
                runtime.loadLevel === 'spike'
                  ? 'border-[#c89f5d]/45 bg-[#c89f5d]/14 text-[var(--ink-amber-soft)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
              }`}
              title={
                hasHpa
                  ? 'CPU 부하를 86%로 올려 HPA 자동 확장을 확인합니다'
                  : 'HPA가 있으면 부하 급증 시 레플리카가 자동 확장됩니다'
              }
            >
              <Activity className="h-3.5 w-3.5" />
              <span>{runtime.loadLevel === 'spike' ? '부하 급증 (CPU 86%)' : '부하 급증 주입'}</span>
            </button>

            <button
              type="button"
              onClick={saveGitBaseline}
              className="flex h-8 items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <GitBranch className="h-3.5 w-3.5 text-[var(--ink-blue)]" />
              <span>모의 Git 기준 저장</span>
            </button>

            <button
              type="button"
              onClick={runArgoSelfHeal}
              className={`flex h-8 items-center gap-1.5 rounded border px-3 text-xs font-medium transition cursor-pointer ${
                reconciled.gitOpsStatus === 'OutOfSync'
                  ? 'border-[#c89f5d]/45 bg-[#c89f5d]/14 text-[var(--ink-amber-soft)] hover:bg-[#c89f5d]/22'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Argo CD 모의 동기화</span>
            </button>
            <button
              type="button"
              onClick={handleCopyAllYaml}
              aria-label="전체 YAML 복사"
              className="flex h-8 items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 text-xs text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              {bundleCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--ink-green)]" />
                  <span className="text-[var(--ink-green-soft)]">복사됨</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">전체 YAML</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadAllYaml}
              className="flex h-8 items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 text-xs text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
              title="kubectl apply용 YAML 파일 다운로드"
              aria-label="YAML 파일 다운로드"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {lastCurl ? (
          <RequestTrace trace={lastCurl} onSelectNode={(id) => {
            selectNode(id)
            setRightOpen(true)
          }} />
        ) : (
          <p className="well-surface mt-2.5 rounded border border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--ink-muted)]">
            요청을 보내 Service가 어떤 Pod에 연결하는지 확인하세요.
          </p>
        )}

        {applyCommand && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-[#7ca4cc]/35 bg-[#7ca4cc]/10 px-3 py-1.5 text-xs">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="font-mono-tech truncate text-[var(--ink-blue-soft)]">
                로컬 적용: <code>{applyCommand}</code>
              </div>
              {hasArgoApp && (
                <div className="text-[11px] text-[var(--ink-secondary)]">
                  Argo CD Application이 포함되어 있습니다. 미설치 상태라면 <code>./lab/scripts/gitops-up.sh</code>를 먼저 실행하세요.
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(applyCommand)}
                className="cursor-pointer rounded border border-[#7ca4cc]/40 px-2 py-0.5 text-[11px] font-medium text-[var(--ink-blue-soft)] hover:bg-[#7ca4cc]/20"
              >
                명령 복사
              </button>
              <button
                type="button"
                onClick={() => setDownloadedFile(null)}
                aria-label="로컬 적용 안내 닫기"
                className="cursor-pointer p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Right Live YAML Editor & Inspector Rail */}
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
        data-tour="sim-editor"
        className={`rail-surface fixed bottom-0 right-0 top-[var(--app-header-height)] z-[28] flex w-[min(100%,24rem)] flex-col border-l border-[var(--border-hairline)] transition-transform duration-200 ${
          rightOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {selectedNode ? (
          <>
            {/* Selected Resource Header */}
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
                    {HEALTH_STYLE[selectedNode.health].label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRightOpen(false)}
                    data-close-drawer
                    className="grid size-8 cursor-pointer place-items-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] xl:hidden"
                    aria-label="에디터 닫기"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="mt-2 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                {selectedNode.summary}
              </p>

              {/* Node Actions Bar */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {activeManifest && !isGeneratedDerivedNode && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        wiringFromManifestId === activeManifest.id
                          ? cancelWiring()
                          : handleStartWiring(activeManifest.id)
                      }
                      className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                        wiringFromManifestId === activeManifest.id
                          ? 'border-[#7ca4cc]/55 bg-[#7ca4cc]/18 text-[var(--ink-blue-strong)]'
                          : 'border-[#7ca4cc]/35 bg-[#7ca4cc]/10 text-[var(--ink-blue-soft)] hover:bg-[#7ca4cc]/20'
                      }`}
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>
                        {wiringFromManifestId === activeManifest.id
                          ? '연결 취소'
                          : '다른 리소스와 연결'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => removeManifest(activeManifest.id)}
                      className="flex items-center gap-1 rounded border border-[#c97074]/35 bg-[#c97074]/10 px-2.5 py-1 text-xs font-medium text-[var(--ink-red-soft)] transition hover:bg-[#c97074]/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>삭제</span>
                    </button>
                  </>
                )}

                {selectedNode.kind === 'pod' && selectedNode.health !== 'terminating' && (
                  <button
                    type="button"
                    onClick={() =>
                      killPod(
                        selectedNode.id,
                        controller ? (controller.kind === 'statefulset' ? 'StatefulSet' : 'ReplicaSet') : undefined,
                      )
                    }
                    className="flex items-center gap-1 rounded border border-[#c97074]/40 bg-[#c97074]/12 px-2.5 py-1 text-xs font-medium text-[var(--ink-red-soft)] transition hover:bg-[#c97074]/22 cursor-pointer"
                  >
                    <ZapOff className="h-3.5 w-3.5" />
                    <span>Pod 장애 주입</span>
                  </button>
                )}

                {isGeneratedDerivedNode && controllerManifestId && (
                  <button
                    type="button"
                    onClick={() => selectNode(`m-${controllerManifestId}`)}
                    className="flex items-center gap-1 rounded border border-[#b3a188]/40 bg-[#b3a188]/12 px-2.5 py-1 text-xs font-medium text-[var(--ink-sand-soft)] transition hover:bg-[#b3a188]/22 cursor-pointer"
                  >
                    <span>상위 {controllerKind} 편집</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Live YAML Editor or Read-Only Generated Manifest */}
            {activeManifest && !isGeneratedDerivedNode ? (
              <YamlEditor
                value={draftYaml}
                dirty={isDirty}
                errorLine={liveParse && !liveParse.ok ? liveParse.line : undefined}
                errorMessage={liveParse && !liveParse.ok ? liveParse.error : null}
                onChange={setDraftYaml}
                onApply={handleApplyYaml}
                onRevert={() => setDraftYaml(activeManifest.yaml)}
              />
            ) : (
              <div className="flex min-h-0 flex-1 flex-col border-b border-[var(--border-hairline)]">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-2">
                  <span className="text-xs font-medium text-[var(--ink-secondary)]">
                    생성된 하위 리소스 YAML (읽기 전용)
                  </span>
                </div>
                <div className="well-surface flex min-h-0 flex-1 flex-col">
                  <YamlCode code={selectedNode.yaml} />
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center px-6 text-center text-[13px] leading-relaxed text-[var(--ink-muted)]">
            <button type="button" onClick={() => setRightOpen(false)} data-close-drawer aria-label="에디터 닫기"
              className="absolute top-2 right-2 grid size-8 cursor-pointer place-items-center hover:text-[var(--ink-primary)] xl:hidden">
              <X className="size-4" />
            </button>
            토폴로지에서 또는 좌측 목록에서 리소스를 선택하면 실시간 YAML 에디터가 열립니다.
          </div>
        )}

        {/* Reconciler Event Stream */}
        <div className="shrink-0">
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-2">
            <div className="font-mono-tech flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              <Radio className="h-3.5 w-3.5 text-[var(--ink-green)]" />
              <span>Reconciler Events</span>
            </div>
            <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
              {events.length}
            </span>
          </div>
          <ul className="hud-scroll well-surface font-mono-tech h-28 space-y-1.5 overflow-y-auto px-4 py-2.5 text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
            {events.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      </aside>

      <SimulationTour />
    </>
  )
}
