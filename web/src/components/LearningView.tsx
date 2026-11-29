import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Box, Check, DoorOpen, Globe, Network, RotateCcw } from 'lucide-react'
import { LAB_GUIDE_URL } from '../data/localLabFiles'
import {
  buildStarterTemplate,
  reconcileCluster,
  replacePod,
  type SimulationRuntime,
} from '../engine/k8sReconciler'
import { traceHttpRequest, type CurlTraceResult } from '../engine/requestTrace'
import { useClusterStore } from '../store/useClusterStore'
import { LearningLabExercise, LearningLabSetup } from './LearningLab'

const LESSONS = [
  { title: '웹앱에 요청 보내기', short: '요청', prompt: '버튼을 눌러 모의 요청이 어느 Pod에 도착하는지 확인하세요.' },
  { title: 'Pod 하나 없애 보기', short: '복구', prompt: 'Pod를 하나 종료해도 웹앱에는 두 개가 필요합니다. 무엇이 새 Pod를 만들까요?' },
  { title: '원하는 Pod 수 선언하기', short: 'YAML', prompt: 'YAML에서 replicas 값을 2에서 3으로 바꿔 적용하세요. Kubernetes가 Pod 수를 맞춥니다.' },
  { title: 'Git에서 배포하고 동기화하기', short: 'GitOps', prompt: 'Git의 설정과 클러스터의 설정을 각각 바꿔 보세요. Argo CD가 두 상태를 어떻게 맞추는지 관찰하세요.' },
  { title: '배운 내용 확인하기', short: '확인', prompt: '두 상황에서 어떤 도구가 무엇을 복구하는지 골라 보세요.' },
]

const REQUEST_PATH = [
  { kind: undefined, name: '브라우저', role: '웹 요청을 보냄', icon: Globe },
  { kind: 'ingress', name: 'Ingress', role: '외부 요청이 들어오는 입구', icon: DoorOpen },
  { kind: 'service', name: 'Service', role: '응답할 수 있는 Pod로 연결', icon: Network },
  { kind: 'pod', name: 'Pod', role: '실행 중인 웹앱이 응답', icon: Box },
] as const

const QUESTIONS = [
  { text: '이 Deployment의 Pod 하나가 사라지면 누가 교체 Pod를 만들까요?', options: ['ReplicaSet', 'Argo CD'], correct: 'ReplicaSet', why: 'ReplicaSet이 Deployment에서 정한 Pod 수를 유지합니다.' },
  { text: 'Git에는 복제본 4개, 클러스터 설정에는 2개가 적혀 있다면 selfHeal을 켠 Argo CD는 어느 값으로 맞출까요?', options: ['클러스터의 2개', 'Git의 4개'], correct: 'Git의 4개', why: 'Argo CD가 Deployment 설정을 Git의 4개로 맞추면 Kubernetes가 실제 Pod 수를 맞춥니다.' },
]

const STARTER = buildStarterTemplate('basic-web')
const INITIAL_RUNTIME: SimulationRuntime = { loadLevel: 'normal', killedPodIds: [], podGenerations: {} }
const GIT_ACTIONS = ['Git에 4개로 커밋', 'Argo CD 동기화', '클러스터만 2개로 변경', '자동 복구 재생']
const PRIMARY = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-[var(--ink-primary)] px-4 py-2 text-sm font-semibold text-[var(--bg-void)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40'
const SECONDARY = 'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-[var(--border-strong)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-elevated)]'

export function LearningView({ active }: { active: boolean }) {
  const setActiveView = useClusterStore((s) => s.setActiveView)
  const [step, setStep] = useState(0)
  const [unlocked, setUnlocked] = useState(0)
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
  const desiredReplicas = step === 3 ? clusterReplicas : step === 2 ? appliedReplicas : 2
  const topology = useMemo(() => {
    const manifests = STARTER
      .filter((manifest) => step === 3 || manifest.id !== 'tpl-argo')
      .map((manifest) => {
        if (manifest.id !== 'tpl-dep') return manifest
        return {
          ...manifest,
          yaml: manifest.yaml.replace('  replicas: 2', `  replicas: ${desiredReplicas}`),
          gitBaselineYaml: step === 3
            ? manifest.yaml.replace('  replicas: 2', `  replicas: ${gitReplicas}`)
            : undefined,
        }
      })
    return reconcileCluster(manifests, step === 1 ? runtime : INITIAL_RUNTIME)
  }, [desiredReplicas, gitReplicas, runtime, step])
  const pods = topology.nodes.filter((node) => node.kind === 'pod')
  const readyPods = pods.filter((node) => node.metrics === 'Ready').length
  const allCorrect = QUESTIONS.every((question, index) => answers[index] === question.correct)
  const stepDone = [trace?.ok, recoveryComplete && !killedPod, appliedReplicas === 3, gitStage === GIT_ACTIONS.length][step]

  function goTo(next: number) {
    setStep(next)
    setUnlocked((current) => Math.max(current, next))
    requestAnimationFrame(() => {
      pageRef.current?.scrollTo(0, 0)
      headingRef.current?.focus({ preventScroll: true })
    })
  }

  function restart() {
    setUnlocked(0)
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
          <h1 className="font-display text-[28px] font-semibold leading-tight tracking-tight text-balance sm:text-[36px]">
            Kubernetes와 GitOps 처음 배우기
          </h1>
          <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-base">
            브라우저에서 웹앱 하나를 관찰하며, Kubernetes가 앱을 어떻게 유지하고 Git의 변경이 어떻게 배포되는지 알아봅니다.
          </p>
          <LearningLabSetup />
        </header>

        <ol aria-label="학습 순서" className="mb-7 flex divide-x divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)]">
          {LESSONS.map((lesson, index) => (
            <li key={lesson.title} className="min-w-0 flex-1">
              <button
                type="button"
                disabled={index > unlocked}
                aria-current={index === step ? 'step' : undefined}
                aria-label={`${index + 1}. ${lesson.title}`}
                onClick={() => goTo(index)}
                className={`flex min-h-11 w-full items-center justify-center gap-1 px-1 text-xs font-medium sm:text-sm ${
                  index === step ? 'bg-[var(--bg-selection)] text-[var(--ink-primary)]' : 'text-[var(--ink-secondary)]'
                } enabled:cursor-pointer enabled:hover:bg-[var(--bg-elevated)] disabled:text-[var(--ink-muted)]`}
              >
                {index < unlocked ? <Check aria-hidden="true" className="size-3 shrink-0" /> : <span>{index + 1}</span>}
                {lesson.short}
              </button>
            </li>
          ))}
        </ol>

        <section aria-labelledby="lesson-heading" className="border-y border-[var(--border-hairline)] py-5 sm:py-7">
          <h2 id="lesson-heading" ref={headingRef} tabIndex={-1} className="font-display text-xl font-semibold sm:text-2xl">
            {LESSONS[step].title}
          </h2>
          <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-base">{LESSONS[step].prompt}</p>

          {step === 0 && (
            <>
              <button type="button" className={`mt-4 ${PRIMARY}`} onClick={() => setTrace(traceHttpRequest(topology.nodes, topology.edges))}>
                요청 보내기 <ArrowRight aria-hidden="true" className="size-4" />
              </button>
              <ol aria-label="웹 요청 경로" className="mt-5 grid gap-1.5 sm:grid-cols-4 sm:gap-3">
                {REQUEST_PATH.map(({ kind, name, role, icon: Icon }, index) => {
                  const reached = trace && (!kind || topology.nodes.some((node) => node.kind === kind && trace.nodeIds.includes(node.id)))
                  return (
                    <li key={name} className="relative rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3 py-2.5 sm:py-4">
                      {index > 0 && <ArrowRight aria-hidden="true" className="absolute -left-[14px] top-1/2 hidden size-4 -translate-y-1/2 bg-[var(--bg-void)] text-[var(--ink-green)] sm:block" />}
                      <div className="flex items-center gap-2 font-semibold">
                        <Icon aria-hidden="true" className={`size-[18px] ${reached ? 'text-[var(--ink-green)]' : 'text-[var(--ink-muted)]'}`} />
                        {name}{reached && <Check aria-hidden="true" className="ml-auto size-4 text-[var(--ink-green)]" />}
                      </div>
                      <p className="mt-1 text-sm text-[var(--ink-secondary)]">{role}</p>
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
              {trace?.ok && (
                <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-[var(--ink-secondary)]">
                  방금 응답한 웹앱은 <strong className="text-[var(--ink-primary)]">Pod 안에서 컨테이너로 실행</strong>됩니다. 이미지는 그 컨테이너를 시작하는 데 필요한 앱과 파일을 묶어 둔 것입니다.
                </p>
              )}
              <details className="mt-4 border-t border-[var(--border-hairline)] pt-2 text-sm text-[var(--ink-secondary)]">
                <summary className="min-h-11 cursor-pointer py-2 font-medium text-[var(--ink-primary)]">이미지 · 컨테이너 · Pod</summary>
                <p className="max-w-[65ch] leading-relaxed">Docker는 이미지를 만들고 컨테이너를 실행하는 도구입니다. Kubernetes는 하나 이상의 컨테이너를 Pod 단위로 배치합니다. 여러 Pod가 같은 이미지로 각자의 컨테이너를 실행할 수 있어, 하나가 사라져도 같은 앱의 새 Pod를 띄울 수 있습니다.</p>
              </details>
            </>
          )}

          {step === 1 && (
            <div className="mt-4">
              <button
                type="button"
                className={PRIMARY}
                disabled={Boolean(killedPod)}
                onClick={() => setRuntime((current) => ({ ...current, killedPodIds: [pods[0].id] }))}
              >
                Pod 하나 종료
              </button>
              <p className="mt-4 flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--ink-sand-soft)]">
                Deployment <ArrowRight aria-hidden="true" className="size-4" /> ReplicaSet <ArrowRight aria-hidden="true" className="size-4" /> Pod
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">클러스터는 앱을 실행하는 한 대 이상의 컴퓨터입니다. 그 안에서 Deployment가 목표를 정하고 ReplicaSet이 그 수만큼 Pod를 유지합니다.</p>
            </div>
          )}

          {step === 2 && (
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
              <button type="submit" className={PRIMARY} disabled={replicaInput !== '3' || appliedReplicas === 3}>YAML 적용</button>
            </form>
          )}

          {step === 3 && (
            <div className="mt-5">
              <p className="mb-3 max-w-[65ch] text-sm leading-relaxed text-[var(--ink-secondary)]">
                Git은 배포 설정의 변경 이력을 저장합니다. 커밋은 그 이력에 남는 변경 단위입니다.
                Argo CD는 Git의 설정을 읽고 관리하는 클러스터와 비교합니다.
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
              <p className="mt-3 max-w-[65ch] text-sm leading-relaxed text-[var(--ink-secondary)]">
                위 버튼은 동기화 과정을 재생합니다. 실제 환경에서는 자동 동기화와 <code>selfHeal</code>을 켜면 Argo CD가 클러스터의 수동 변경을 Git 기준으로 되돌립니다.
              </p>
            </div>
          )}

          {(step === 1 || step === 2) && (
            <div className="mt-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-well)] p-3 sm:p-4">
              <p role="status" className="text-sm font-medium text-[var(--ink-primary)]">
                {readyPods}/{desiredReplicas}개 Pod 준비
                {killedPod ? ' · 교체 Pod 생성 중' : step === 1 && recoveryComplete ? ' · ReplicaSet이 교체 Pod를 만들었습니다.' : ''}
              </p>
              <ul aria-label="실행 중인 Pod 목록" className="mt-3 grid gap-2 sm:grid-cols-3">
                {pods.map((pod) => (
                  <li key={pod.id} className="flex items-center gap-2 text-sm text-[var(--ink-secondary)]">
                    <Box aria-hidden="true" className={`size-4 shrink-0 ${pod.id === killedPod ? 'text-[var(--ink-red)]' : 'text-[var(--ink-green)]'}`} />
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-mono-tech text-xs">{pod.name}</span>
                      {pod.id === killedPod ? ' · 종료 중' : step === 1 && runtime.podGenerations[pod.id] ? ' · 새 Pod' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {step < 4 && <LearningLabExercise key={step} step={step} />}

          {step === 4 && (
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
              {allCorrect && (
                <div className="mt-4">
                  <p role="status" className="font-semibold text-[var(--ink-green-soft)]">입문 과정을 마쳤습니다.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => setActiveView('simulation')} className={PRIMARY}>
                      자유 실험 열기 <ArrowRight aria-hidden="true" className="size-4" />
                    </button>
                    <button type="button" onClick={() => setActiveView('scenarios')} className={SECONDARY}>시나리오 둘러보기</button>
                    <a href={LAB_GUIDE_URL} download="k8s-local-lab.md" className={SECONDARY}>터미널 실습 가이드 내려받기</a>
                  </div>
                  <p className="mt-2 text-sm text-[var(--ink-secondary)]">터미널 실습에서는 Docker와 k3d로 실제 클러스터를 띄워 같은 흐름을 확인합니다.</p>
                </div>
              )}
            </>
          )}
        </section>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {step > 0 && <button type="button" onClick={() => goTo(step - 1)} className={SECONDARY}><ArrowLeft aria-hidden="true" className="size-4" />이전</button>}
          {step < LESSONS.length - 1 && (
            <button type="button" className={PRIMARY} disabled={!stepDone} onClick={() => goTo(step + 1)}>
              다음 <ArrowRight aria-hidden="true" className="size-4" />
            </button>
          )}
          {(unlocked > 0 || trace) && (
            <button type="button" onClick={restart} className={`ml-auto ${SECONDARY}`}>
              <RotateCcw aria-hidden="true" className="size-4" /> 다시 시작
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
