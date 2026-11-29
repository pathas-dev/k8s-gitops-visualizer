import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Box, Check, DoorOpen, Globe, Network, RotateCcw, Server } from 'lucide-react'
import {
  buildStarterTemplate,
  reconcileCluster,
  replacePod,
  type SimulationRuntime,
} from '../engine/k8sReconciler'
import { traceHttpRequest, type CurlTraceResult } from '../engine/requestTrace'
import { useClusterStore } from '../store/useClusterStore'
import {
  LearningClusterSetup,
  LearningEnvBar,
  LearningLabExercise,
  readStoredPlatform,
  readStoredWorkspace,
  saveLabPreference,
  type LabPlatform,
  type LabWorkspaceMode,
} from './LearningLab'

const LESSONS = [
  {
    title: 'k3d로 로컬 Kubernetes 클러스터 띄우기',
    short: '1. 클러스터',
    prompt: '가장 먼저 내 컴퓨터(Docker) 안에 연습용 Kubernetes 클러스터 1대(노드 3개)를 띄웁니다. 아래 명령을 순서대로 복사해 실행하세요.',
  },
  {
    title: '첫 웹앱 배포하고 요청 보내기',
    short: '2. 요청',
    prompt: '클러스터가 준비됐으니 실제 웹앱(whoami)을 배포하고, 브라우저/curl 요청이 Ingress → Service → Pod까지 어떻게 도달하는지 확인합니다.',
  },
  {
    title: 'Pod 삭제 & Kubernetes 자가치유',
    short: '3. 자가치유',
    prompt: '실행 중인 Pod를 하나 지워 봅니다. Deployment와 ReplicaSet이 목표 개수를 어떻게 자동으로 되살리는지 브라우저와 터미널에서 확인하세요.',
  },
  {
    title: 'YAML로 원하는 Pod 수 선언하기',
    short: '4. YAML 선언',
    prompt: '명령어가 아니라 YAML 파일의 원하는 상태(replicas)를 2에서 3으로 바꿔 적용합니다. Kubernetes는 항상 선언된 목표 수에 실제 Pod를 맞춥니다.',
  },
  {
    title: 'Argo CD 설치 & 로컬 GitOps 동기화',
    short: '5. GitOps',
    prompt: '이제 Git 저장소(로컬 Git 서버)를 연결하고 Argo CD를 설치합니다. 수동 조작(Drift)을 자동으로 되돌리고 Git 커밋으로 배포하는 흐름을 실습합니다.',
  },
  {
    title: '배운 내용 확인 & 실전 시나리오로 이동',
    short: '6. 확인',
    prompt: '지금까지 배운 Kubernetes 복구 루프와 GitOps 동기화 루프의 차이를 점검하고, 다음 실전 시나리오로 이어갑니다.',
  },
]

const REQUEST_PATH = [
  { kind: undefined, name: '브라우저 / curl', role: 'prod.localhost로 웹 요청 전송', icon: Globe },
  { kind: 'ingress', name: 'Ingress (Traefik)', role: 'Host 헤더를 보고 연결할 Service 선택', icon: DoorOpen },
  { kind: 'service', name: 'Service (ClusterIP)', role: 'Ready 상태인 Pod 중 하나로 부하 분산', icon: Network },
  { kind: 'pod', name: 'Pod (컨테이너)', role: 'whoami 앱이 자신의 Hostname으로 응답', icon: Box },
] as const

const QUESTIONS = [
  {
    text: '이 Deployment의 Pod 하나가 사라지면 누가 교체 Pod를 만들까요?',
    options: ['ReplicaSet', 'Argo CD'],
    correct: 'ReplicaSet',
    why: 'ReplicaSet이 클러스터 안에서 Deployment가 정한 Pod 수를 유지합니다.',
  },
  {
    text: 'Git에는 복제본 4개, 클러스터 설정에는 2개가 적혀 있다면 selfHeal을 켠 Argo CD는 어느 값으로 맞출까요?',
    options: ['클러스터의 2개', 'Git의 4개'],
    correct: 'Git의 4개',
    why: 'Argo CD가 Deployment 설정을 Git의 4개로 되돌리면, Kubernetes(ReplicaSet)가 실제 Pod 수를 4개로 맞춥니다.',
  },
  {
    text: 'CI가 새 도커 이미지를 Harbor(레지스트리)에 푸시했을 때, 기본 설정의 Argo CD가 클러스터에 반영하려면 무엇이 바뀌어야 할까요?',
    options: ['Harbor에 새 이미지가 올라오기만 하면 됨', 'Git 매니페스트의 이미지 태그가 변경·커밋되어야 함'],
    correct: 'Git 매니페스트의 이미지 태그가 변경·커밋되어야 함',
    why: 'Argo CD는 레지스트리가 아니라 Git 저장소의 선언(YAML·Kustomize·Helm)을 감시합니다. CI로 이미지를 푸시한 뒤 Git의 이미지 태그를 갱신해야 Argo CD가 변경분을 동기화합니다.',
  },
  {
    text: '외부 도메인 요청을 내부 Service로 라우팅할 때, Ingress YAML과 Ingress Controller(Traefik/NGINX)의 역할 차이는 무엇일까요?',
    options: [
      'Ingress는 라우팅 규칙(YAML), Ingress Controller가 실제 트래픽을 전달하는 실행체',
      'Ingress가 직접 웹 서버로 실행되고 Controller는 Git만 감시',
    ],
    correct: 'Ingress는 라우팅 규칙(YAML), Ingress Controller가 실제 트래픽을 전달하는 실행체',
    why: 'Ingress 리소스만 만들어서는 트래픽이 흐르지 않습니다. 클러스터 안에서 실행 중인 Ingress Controller(k3d의 Traefik 등)가 Ingress 규칙을 읽어 실제 프록시·라우팅을 처리합니다.',
  },
]

const STARTER = buildStarterTemplate('basic-web')
const INITIAL_RUNTIME: SimulationRuntime = { loadLevel: 'normal', killedPodIds: [], podGenerations: {} }
const GIT_ACTIONS = ['Git에 4개로 커밋', 'Argo CD 동기화', '클러스터만 2개로 변경', '자동 복구 재생']
const PRIMARY = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--ink-primary)] px-4 py-2 text-sm font-semibold text-[var(--bg-void)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40'
const SECONDARY = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-[var(--border-strong)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-elevated)]'

export function LearningView({ active }: { active: boolean }) {
  const setActiveView = useClusterStore((s) => s.setActiveView)
  const [step, setStep] = useState(0)
  const [completed, setCompleted] = useState<Record<number, boolean>>({})
  const [clusterReady, setClusterReady] = useState(false)
  const [platform, setPlatform] = useState<LabPlatform>(readStoredPlatform)
  const [workspace, setWorkspace] = useState<LabWorkspaceMode>(readStoredWorkspace)

  const [trace, setTrace] = useState<CurlTraceResult | null>(null)
  const [runtime, setRuntime] = useState(INITIAL_RUNTIME)
  const [replicaInput, setReplicaInput] = useState('2')
  const [appliedReplicas, setAppliedReplicas] = useState(2)
  const [gitStage, setGitStage] = useState(0)
  const [answers, setAnswers] = useState<Record<number, string>>({})

  const pageRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const killedPod = runtime.killedPodIds[0]
  const recoveryComplete = Object.keys(runtime.podGenerations).length > 0

  useEffect(() => {
    if (!killedPod) return
    const timer = window.setTimeout(() => setRuntime((current) => replacePod(current, killedPod)), 1700)
    return () => window.clearTimeout(timer)
  }, [killedPod])

  const gitReplicas = gitStage === 0 ? 3 : 4
  const clusterReplicas = [3, 3, 4, 2, 4][gitStage]
  const desiredReplicas = step === 4 ? clusterReplicas : step === 3 ? appliedReplicas : 2
  const topology = useMemo(() => {
    const manifests = STARTER
      .filter((manifest) => step === 4 || manifest.id !== 'tpl-argo')
      .map((manifest) => {
        if (manifest.id !== 'tpl-dep') return manifest
        return {
          ...manifest,
          yaml: manifest.yaml.replace('  replicas: 2', `  replicas: ${desiredReplicas}`),
          gitBaselineYaml: step === 4
            ? manifest.yaml.replace('  replicas: 2', `  replicas: ${gitReplicas}`)
            : undefined,
        }
      })
    return reconcileCluster(manifests, step === 2 ? runtime : INITIAL_RUNTIME)
  }, [desiredReplicas, gitReplicas, runtime, step])

  const pods = topology.nodes.filter((node) => node.kind === 'pod')
  const readyPods = pods.filter((node) => node.metrics === 'Ready').length
  const allCorrect = QUESTIONS.every((question, index) => answers[index] === question.correct)

  useEffect(() => {
    const stepComplete = [
      clusterReady,
      Boolean(trace?.ok),
      recoveryComplete && !killedPod,
      appliedReplicas === 3,
      gitStage === GIT_ACTIONS.length,
      allCorrect,
    ][step]
    if (stepComplete) {
      setCompleted((prev) => (prev[step] ? prev : { ...prev, [step]: true }))
    }
  }, [allCorrect, appliedReplicas, clusterReady, gitStage, killedPod, recoveryComplete, step, trace])

  function handlePlatform(next: LabPlatform) {
    setPlatform(next)
    saveLabPreference('platform', next)
  }

  function handleWorkspace(next: LabWorkspaceMode) {
    setWorkspace(next)
    saveLabPreference('workspace', next)
  }

  function goTo(next: number) {
    setStep(next)
    requestAnimationFrame(() => {
      pageRef.current?.scrollTo(0, 0)
      headingRef.current?.focus({ preventScroll: true })
    })
  }

  function restart() {
    setCompleted({})
    setClusterReady(false)
    setTrace(null)
    setRuntime(INITIAL_RUNTIME)
    setReplicaInput('2')
    setAppliedReplicas(2)
    setGitStage(0)
    setAnswers({})
    goTo(0)
  }

  return (
    <div ref={pageRef} hidden={!active} className="hud-scroll fixed inset-x-0 bottom-0 top-[var(--app-header-height)] overflow-y-auto">
      <div className="mx-auto max-w-[1040px] break-keep px-4 py-6 sm:px-8 sm:py-10">
        <header className="mb-6">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--ink-blue-soft)]">
            <Server aria-hidden="true" className="size-3.5" />
            <span>브라우저 미리보기 + 로컬 k3d · Argo CD 터미널 동시 실습</span>
          </div>
          <h1 className="font-display mt-1.5 text-[28px] font-semibold leading-tight tracking-tight text-balance sm:text-[36px]">
            Kubernetes와 GitOps 처음 배우기
          </h1>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-base">
            1단계에서 내 컴퓨터에 k3d 클러스터를 먼저 띄운 뒤, 각 단계의 개념을 브라우저에서 먼저 눈으로 확인하고 아래 터미널 명령을 그대로 따라 치며 실습합니다. 모든 단계는 자유롭게 건너뛰거나 다시 볼 수 있습니다.
          </p>
          <LearningEnvBar
            platform={platform}
            workspace={workspace}
            onChangePlatform={handlePlatform}
            onChangeWorkspace={handleWorkspace}
          />
          <details className="mt-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)] sm:px-4">
            <summary className="cursor-pointer py-1 font-semibold text-[var(--ink-primary)]">
              배경 지식 연결하기: Docker Compose · CI/CD · GitOps · Rancher 역할 한눈에 보기
            </summary>
            <div className="mt-2.5 space-y-2 leading-relaxed">
              <div className="font-mono-tech rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3 py-2 text-[11.5px] text-[var(--ink-blue-soft)]">
                Dockerfile / BuildKit 빌드 → Docker Hub · Harbor 푸시 → Git 매니페스트 태그 갱신 → Argo CD Pull 동기화 → K8s 클러스터
              </div>
              <p>
                <strong>Compose vs. K8s:</strong> <code>docker-compose.yml</code>은 내 PC 개발 실행에 편리하고, Kubernetes YAML과 GitOps는 여러 노드에서의 자동 복구(Self-Heal)·무중단 배포·Git 이력 추적을 위해 역할을 나누어 씁니다.
              </p>
              <p>
                <strong>Argo CD vs. Rancher:</strong> Argo CD가 <strong>앱 배포 자동화</strong>를 담당한다면, Rancher는 여러 K8s 클러스터를 한곳에서 생성·보안·모니터링하는 <strong>클러스터 통합 관리 도구</strong>입니다.
              </p>
              <button
                type="button"
                onClick={() => setActiveView('guide')}
                className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--ink-blue-soft)] underline underline-offset-4"
              >
                리소스 가이드에서 상세 비교 보기 <ArrowRight aria-hidden="true" className="size-3.5" />
              </button>
            </div>
          </details>
        </header>

        <ol aria-label="학습 순서" className="mb-7 grid grid-cols-2 divide-x divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] sm:grid-cols-6 sm:divide-y-0">
          {LESSONS.map((lesson, index) => (
            <li key={lesson.title} className="min-w-0">
              <button
                type="button"
                aria-current={index === step ? 'step' : undefined}
                aria-label={`${index + 1}. ${lesson.title}`}
                onClick={() => goTo(index)}
                className={`flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 px-2 text-xs font-medium transition sm:text-[13px] ${
                  index === step
                    ? 'bg-[var(--bg-selection)] text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {completed[index] && <Check aria-hidden="true" className="size-3.5 shrink-0 text-[var(--ink-green)]" />}
                <span className="truncate">{lesson.short}</span>
              </button>
            </li>
          ))}
        </ol>

        <section aria-labelledby="lesson-heading" className="border-y border-[var(--border-hairline)] py-5 sm:py-7">
          <h2 id="lesson-heading" ref={headingRef} tabIndex={-1} className="font-display text-xl font-semibold sm:text-2xl">
            {step + 1}. {LESSONS[step].title}
          </h2>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-base">{LESSONS[step].prompt}</p>

          {step === 0 && (
            <LearningClusterSetup
              platform={platform}
              workspace={workspace}
              clusterReady={clusterReady}
              onToggleReady={() => setClusterReady((prev) => !prev)}
            />
          )}

          {step === 1 && (
            <>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" className={PRIMARY} onClick={() => setTrace(traceHttpRequest(topology.nodes, topology.edges))}>
                  브라우저에서 요청 흐름 보기 <ArrowRight aria-hidden="true" className="size-4" />
                </button>
              </div>
              <ol aria-label="웹 요청 경로" className="mt-5 grid gap-1.5 sm:grid-cols-4 sm:gap-3">
                {REQUEST_PATH.map(({ kind, name, role, icon: Icon }, index) => {
                  const reached = trace && (!kind || topology.nodes.some((node) => node.kind === kind && trace.nodeIds.includes(node.id)))
                  return (
                    <li key={name} className="relative rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3 py-2.5 sm:py-4">
                      {index > 0 && <ArrowRight aria-hidden="true" className="absolute -left-[14px] top-1/2 hidden size-4 -translate-y-1/2 bg-[var(--bg-void)] text-[var(--ink-green)] sm:block" />}
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Icon aria-hidden="true" className={`size-[18px] shrink-0 ${reached ? 'text-[var(--ink-green)]' : 'text-[var(--ink-muted)]'}`} />
                        <span className="truncate">{name}</span>
                        {reached && <Check aria-hidden="true" className="ml-auto size-4 shrink-0 text-[var(--ink-green)]" />}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">{role}</p>
                      {kind === 'pod' && trace?.ok && (
                        <code className="mt-1 block text-xs text-[var(--ink-green-soft)] [overflow-wrap:anywhere]">
                          {trace.hops.at(-1)}
                        </code>
                      )}
                    </li>
                  )
                })}
              </ol>
              <div role="status" className="mt-3 text-sm text-[var(--ink-green-soft)]">
                {trace && (trace.ok ? 'HTTP 200 · Pod가 웹 요청에 응답했습니다.' : trace.detail)}
              </div>
              <details className="mt-4 border-t border-[var(--border-hairline)] pt-2 text-sm text-[var(--ink-secondary)]">
                <summary className="min-h-10 cursor-pointer py-2 font-medium text-[var(--ink-primary)]">개념 요약: 이미지 · 컨테이너 · Pod · Service · Ingress</summary>
                <div className="max-w-[68ch] space-y-2 leading-relaxed">
                  <p>
                    <strong>이미지</strong>(<code>traefik/whoami:v1.10</code>)는 실행 파일 묶음이고, <strong>Pod</strong>는 그 컨테이너를 감싸 고유 IP를 주는 실행 단위입니다. Pod는 언제든 교체되며 IP가 바뀌기 때문에 <strong>Service</strong>가 고정 이름을 제공하고, <strong>Ingress</strong>가 <code>prod.localhost</code> 같은 외부 도메인 요청을 Service로 넘겨줍니다.
                  </p>
                  <p className="text-xs sm:text-[13px]">
                    <strong>Docker 네트워크 vs. Service &amp; 브라우저 호출 주소:</strong> Compose의 컨테이너 이름 통신처럼 클러스터 안에서는 Service 이름(<code>demo-web-svc</code>, <code>backend:3000</code>)으로 통신합니다. 단, 사용자 브라우저(프런트 JS)는 클러스터 밖에 있어 내부 Service 주소를 직접 부르지 못하고 외부 도메인 경로(<code>/api/items</code>)로 보내면 Ingress/프록시가 내부 Service로 전달합니다.
                  </p>
                  <p className="text-xs sm:text-[13px]">
                    <strong>Ingress YAML vs. Ingress Controller(Traefik / NGINX):</strong> <code>Ingress</code>는 도메인·경로 라우팅 <strong>규칙표(YAML)</strong>이고, 그 규칙을 읽어 실제 외부 트래픽을 전달하는 실행 프로그램(Pod)이 <strong>Ingress Controller</strong>(k3d는 <code>Traefik</code> 내장, 실무에선 <code>NGINX Ingress Controller</code>도 흔함)입니다. 컨트롤러가 문지기 프록시 역할을 하므로 단순 라우팅만이라면 별도 Nginx Pod를 또 띄우지 않아도 됩니다.
                  </p>
                </div>
              </details>
            </>
          )}

          {step === 2 && (
            <div className="mt-4">
              <button
                type="button"
                className={PRIMARY}
                disabled={Boolean(killedPod)}
                onClick={() => setRuntime((current) => ({ ...current, killedPodIds: [pods[0].id] }))}
              >
                브라우저에서 Pod 하나 종료해 보기
              </button>
              <p className="mt-4 flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--ink-sand-soft)]">
                Deployment <ArrowRight aria-hidden="true" className="size-4" /> ReplicaSet <ArrowRight aria-hidden="true" className="size-4" /> Pod
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                Deployment가 목표 수(2)를 선언하면 ReplicaSet이 실제 실행 중인 Pod 개수를 감시해 부족할 때 즉시 새 Pod를 만듭니다.
              </p>
            </div>
          )}

          {step === 3 && (
            <>
              <form
                className="mt-4 flex flex-wrap items-end gap-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (replicaInput === '3') setAppliedReplicas(3)
                }}
              >
                <div className="font-mono-tech rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3 py-2 text-sm">
                  <div className="text-[var(--ink-secondary)]">kind: Deployment</div>
                  <div className="text-[var(--ink-secondary)]">spec:</div>
                  <label className="ml-4 inline-flex items-center gap-2 text-[var(--yaml-key)]">
                    replicas:
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={replicaInput}
                      onChange={(event) => setReplicaInput(event.target.value)}
                      className="min-h-11 w-12 rounded border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-center text-[var(--yaml-number)]"
                    />
                  </label>
                </div>
                <button type="submit" className={PRIMARY} disabled={replicaInput !== '3' || appliedReplicas === 3}>
                  YAML 적용 (3으로 변경)
                </button>
              </form>
              <details className="mt-4 border-t border-[var(--border-hairline)] pt-2 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-[13px]">
                <summary className="min-h-10 cursor-pointer py-2 font-medium text-[var(--ink-primary)]">
                  수동 YAML 적용 vs. Kustomize vs. Helm — 언제 무엇을 쓸까요?
                </summary>
                <div className="max-w-[68ch] space-y-1.5">
                  <p>
                    Git 없이 YAML 파일을 직접 수정해 <code>kubectl apply</code>로 적용하는 것이 가장 기본적인 로컬 테스트 방법입니다.
                  </p>
                  <p>
                    <strong>고정 YAML vs. Kustomize vs. Helm:</strong> 순수 YAML은 값을 그대로 적는(<code>replicas: 3</code>) 가장 단순한 방식입니다. 이 실습의 <strong>Kustomize</strong>는 원본(<code>base/</code>)을 유지한 채 환경별 차이만 <code>overlays/prod/patch-replicas.yaml</code>로 덮어씁니다. <strong>Helm Chart</strong>는 <code>{'{{ .Values.replicaCount }}'}</code>처럼 변수화해 <code>values.yaml</code>로 주입하는 패키지입니다. 복잡한 멀티 환경이 아니라면 YAML이나 Kustomize만으로도 충분합니다.
                  </p>
                </div>
              </details>
            </>
          )}

          {step === 4 && (
            <div className="mt-5">
              <p className="mb-3 max-w-[68ch] text-sm leading-relaxed text-[var(--ink-secondary)]">
                GitOps가 Git을 단일 진실 원천으로 삼는 방법론이라면, Argo CD는 이를 K8s에서 구현한 도구입니다(마치 VCS와 Git의 관계). Argo CD는 Git과 실제 클러스터를 계속 비교해 다르면(OutOfSync) 자동으로 맞춥니다(Self-Heal).
              </p>
              <dl aria-live="polite" className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-well)] text-sm">
                <div className="p-3"><dt className="text-[var(--ink-secondary)]">Git의 목표</dt><dd className="mt-1 text-lg font-semibold">{gitReplicas}개</dd></div>
                <div className="p-3"><dt className="text-[var(--ink-secondary)]">클러스터 설정</dt><dd className="mt-1 text-lg font-semibold">{clusterReplicas}개</dd></div>
              </dl>
              <div role="status" className="mt-3 text-sm text-[var(--ink-secondary)]">
                <span className={gitReplicas === clusterReplicas ? 'font-semibold text-[var(--ink-green-soft)]' : 'font-semibold text-[var(--ink-amber-soft)]'}>
                  {gitReplicas === clusterReplicas ? 'Synced · 설정 일치' : 'OutOfSync · 설정 차이'}
                </span>
                {' / '}{readyPods}개 Pod 준비{readyPods === clusterReplicas && ' · Healthy'}
              </div>
              {gitStage < GIT_ACTIONS.length && (
                <button type="button" className={`mt-4 ${PRIMARY}`} onClick={() => setGitStage((current) => Math.min(current + 1, GIT_ACTIONS.length))}>
                  {GIT_ACTIONS[gitStage]}
                </button>
              )}
              <details className="mt-4 border-t border-[var(--border-hairline)] pt-2 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-[13px]">
                <summary className="min-h-10 cursor-pointer py-2 font-medium text-[var(--ink-primary)]">
                  GitLab Runner(CI)와 Argo CD(CD)는 어떻게 다르고 연결되나요?
                </summary>
                <div className="max-w-[68ch] space-y-1.5">
                  <p>
                    <strong>Push CI vs. Pull CD:</strong> GitLab Runner 등 CI는 <code>Dockerfile</code>을 <code>BuildKit(docker buildx)</code>으로 빌드해 <strong>Docker Hub · Harbor</strong>에 푸시하고, <strong>클러스터 내부</strong>에서 도는 Argo CD 컨트롤러는 <strong>Git 저장소</strong>를 Pull 감시해 변경분만 클러스터에 반영합니다.
                  </p>
                  <p>
                    <strong>핵심 연결 고리:</strong> 기본 Argo CD는 Harbor가 아니라 <strong>Git 매니페스트의 <code>image:</code> 태그 변경</strong>을 감시합니다. CI가 새 이미지를 푸시한 뒤 Git의 이미지 태그를 갱신해야 배포가 시작됩니다.
                  </p>
                  <p>
                    <strong>변수 주입 시점:</strong> Kustomize나 Helm 차트를 쓰는 경우, Argo CD가 Git에서 파일을 읽어 클러스터에 적용하기 직전에 <code>values.yaml</code>이나 패치를 렌더링해 최종 YAML을 만듭니다.
                  </p>
                </div>
              </details>
            </div>
          )}

          {(step === 2 || step === 3) && (
            <div className="mt-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-well)] p-3 sm:p-4">
              <p role="status" className="text-sm font-medium text-[var(--ink-primary)]">
                {readyPods}/{desiredReplicas}개 Pod 준비
                {killedPod ? ' · 교체 Pod 생성 중' : step === 2 && recoveryComplete ? ' · ReplicaSet이 교체 Pod를 만들었습니다.' : ''}
              </p>
              <ul aria-label="실행 중인 Pod 목록" className="mt-3 grid gap-2 sm:grid-cols-3">
                {pods.map((pod) => (
                  <li key={pod.id} className="flex items-center gap-2 text-sm text-[var(--ink-secondary)]">
                    <Box aria-hidden="true" className={`size-4 shrink-0 ${pod.id === killedPod ? 'text-[var(--ink-red)]' : 'text-[var(--ink-green)]'}`} />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-mono-tech text-xs">{pod.name}</span>
                      {pod.id === killedPod ? ' · 종료 중' : step === 2 && runtime.podGenerations[pod.id] ? ' · 새 Pod' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {step >= 1 && <LearningLabExercise key={`${step}-${platform}-${workspace}`} step={step} platform={platform} workspace={workspace} />}

          {step === 5 && (
            <>
              {QUESTIONS.map((question, index) => (
                <fieldset key={question.text} className="mt-5 border-b border-[var(--border-hairline)] pb-4">
                  <legend className="text-sm font-semibold leading-relaxed">{question.text}</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {question.options.map((option) => (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={answers[index] === option}
                        onClick={() => setAnswers((current) => ({ ...current, [index]: option }))}
                        className={`${SECONDARY} aria-pressed:border-[var(--accent-signal)] aria-pressed:bg-[var(--bg-selection)]`}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                  <p role="status" className="mt-2 text-sm text-[var(--ink-secondary)]">
                    {answers[index] && (answers[index] === question.correct ? question.why : '앞선 실습에서 누가 목표를 정했고 누가 그 값을 맞췄는지 떠올려 보세요.')}
                  </p>
                </fieldset>
              ))}
              <div className="mt-5">
                {allCorrect && <p role="status" className="mb-3 font-semibold text-[var(--ink-green-soft)]">기초 과정을 모두 확인했습니다! 이제 실전 시나리오와 3D 시뮬레이션으로 이어가 보세요.</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setActiveView('scenarios')} className={PRIMARY}>
                    실전 시나리오 따라 하기 <ArrowRight aria-hidden="true" className="size-4" />
                  </button>
                  <button type="button" onClick={() => setActiveView('simulation')} className={SECONDARY}>
                    3D 자유 시뮬레이션 열기
                  </button>
                  <button type="button" onClick={() => setActiveView('guide')} className={SECONDARY}>
                    <BookOpen aria-hidden="true" className="size-4" />
                    YAML 리소스 가이드 보기
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {step > 0 && <button type="button" onClick={() => goTo(step - 1)} className={SECONDARY}><ArrowLeft aria-hidden="true" className="size-4" />이전 단계</button>}
          {step < LESSONS.length - 1 && (
            <button type="button" className={PRIMARY} onClick={() => goTo(step + 1)}>
              다음 단계 <ArrowRight aria-hidden="true" className="size-4" />
            </button>
          )}
          <button type="button" onClick={restart} className={`ml-auto ${SECONDARY}`}>
            <RotateCcw aria-hidden="true" className="size-4" /> 처음부터 다시
          </button>
        </div>
      </div>
    </div>
  )
}
