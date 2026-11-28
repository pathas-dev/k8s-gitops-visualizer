import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react'
import { useClusterStore } from '../store/useClusterStore'
import { useSimulationStore, type TourKind } from '../store/useSimulationStore'

type Placement = 'right' | 'left' | 'top' | 'bottom' | 'inside-top'

interface TourStepDef {
  id: string
  target: string
  placement: Placement
  title: string
  body: string
  hint?: string
  requiresLeftRail?: boolean
  requiresRightRail?: boolean
}

const MAIN_TOUR_STEPS: TourStepDef[] = [
  {
    id: 'main-canvas',
    target: 'sim-canvas',
    placement: 'inside-top',
    title: '실시간 3D 쿠버네티스 토폴로지',
    body: '기본 웹앱(Ingress → Service → Deployment · 2 Pods + Argo CD)이 live 상태로 구성되어 있습니다. 3D 노드를 클릭해 선택하고, 마우스 드래그·휠 또는 숫자 1~4 키로 시점을 전환할 수 있습니다.',
  },
  {
    id: 'main-empty-tpl',
    target: 'tpl-empty',
    placement: 'right',
    requiresLeftRail: true,
    title: '빈 클러스터에서 직접 조립해 보기',
    body: "이 영역에서 스타터 템플릿을 전환할 수 있습니다. 지금 강조된 '빈 클러스터' 버튼을 누르면 아무 리소스도 없는 상태에서 하나씩 추가하고 직접 연결해 볼 수 있습니다.",
    hint: '지금 강조된 [빈 클러스터] 버튼을 바로 클릭해도 됩니다',
  },
  {
    id: 'main-palette',
    target: 'sim-palette',
    placement: 'right',
    requiresLeftRail: true,
    title: '리소스 추가 & 자동 확장 바닥 구역',
    body: '+ Ingress, + Service, + Deploy, + ConfigMap, + HPA, + Pod, + Argo CD 버튼으로 원하는 리소스를 추가하세요. 추가되는 리소스에 맞춰 3D 바닥 영역도 자동으로 생성되고 넓어집니다.',
  },
  {
    id: 'main-editor',
    target: 'sim-editor',
    placement: 'left',
    requiresRightRail: true,
    title: '라이브 YAML 에디터 & 시각적 연결',
    body: "우측 에디터에서 YAML을 직접 수정하고 '적용 ⌘↵'을 누르면 3D 구조와 진단 경고가 즉시 갱신됩니다. '다른 리소스와 연결' 버튼을 누르면 YAML 필드까지 자동으로 이어줍니다.",
  },
  {
    id: 'main-dock',
    target: 'sim-dock',
    placement: 'top',
    title: '트래픽 추적 · 부하 급증 · GitOps 자가복구',
    body: '하단 도크에서 curl 트래픽 경로 트레이스, 부하 급증(HPA 확장), Git 기준 저장 및 Argo CD Self-Heal을 실험해 보세요. 상단 탭에서는 시나리오와 리소스 가이드도 확인할 수 있습니다.',
  },
]

function getEmptyTourSteps(manifestCount: number): TourStepDef[] {
  return [
    {
      id: 'empty-palette',
      target: 'sim-palette',
      placement: 'right',
      requiresLeftRail: true,
      title: '빈 클러스터: 리소스를 하나씩 추가해 보세요',
      body: '지금 활성화된 + Deploy → + Service → + Ingress(또는 + ConfigMap) 버튼을 차례로 눌러 보세요. 리소스를 추가하면 빈 캔버스에 해당 바닥 구역이 새로 생기고 개수가 늘어날수록 영역도 함께 확장됩니다.',
      hint: '지금 강조된 팔레트 버튼을 직접 눌러 바로 추가해 보세요',
    },
    {
      id: 'empty-list',
      target: 'sim-manifest-list',
      placement: 'right',
      requiresLeftRail: true,
      title: '리소스 목록에서 선택 · 연결 · 진단 확인',
      body: '추가한 리소스 우측의 연결 아이콘(🔗)이나 우측 에디터의 "다른 리소스와 연결"을 누르면 두 리소스를 이어주는 YAML 필드를 자동 설정하고 하단에서 연결 이상 여부를 실시간 확인합니다.',
    },
    manifestCount === 0
      ? {
          id: 'empty-import',
          target: 'empty-import-basic',
          placement: 'bottom',
          title: '또는 기본 웹앱 구성만 바로 불러오기',
          body: '하나씩 만드는 대신 "기본 웹앱 불러오기"를 누르면 빈 클러스터 작업 공간을 그대로 유지한 채 Ingress · Service · Deployment 기본 구성만 바로 가져와 수정할 수 있습니다.',
          hint: '클릭해도 기본 웹앱 탭으로 이동하지 않고 현재 작업 공간에 채워집니다',
        }
      : {
          id: 'empty-dock',
          target: 'sim-dock',
          placement: 'top',
          title: '이제 트래픽과 GitOps 동작을 실험해 보세요',
          body: '리소스가 추가되었습니다! 하단의 트래픽 전송(curl), 부하 급증 주입, Git 기준 저장, Argo CD Self-Heal 버튼으로 방금 구성한 클러스터의 동작을 바로 테스트할 수 있습니다.',
        },
  ]
}

interface SpotlightRect {
  left: number
  top: number
  width: number
  height: number
  right: number
  bottom: number
}

const TOUR_BADGE: Record<TourKind, string> = {
  main: 'SIMULATION GUIDE',
  empty: 'EMPTY CLUSTER',
}

export function SimulationTour() {
  const { setLeftOpen, setRightOpen } = useClusterStore()
  const {
    activeTour,
    tourStepIndex,
    manifests,
    closeTour,
    nextTourStep,
    prevTourStep,
  } = useSimulationStore()

  const steps = useMemo(() => {
    if (activeTour === 'empty') return getEmptyTourSteps(manifests.length)
    if (activeTour === 'main') return MAIN_TOUR_STEPS
    return []
  }, [activeTour, manifests.length])

  const step = steps[Math.min(tourStepIndex, Math.max(0, steps.length - 1))] ?? null
  const cardRef = useRef<HTMLDivElement>(null)
  const [spot, setSpot] = useState<SpotlightRect | null>(null)
  const [cardSize, setCardSize] = useState<{ w: number; h: number }>({ w: 320, h: 200 })

  const measureTarget = useCallback(() => {
    if (!step) {
      setSpot(null)
      return
    }
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`)
    if (!el) {
      setSpot(null)
      return
    }
    const raw = el.getBoundingClientRect()
    if (raw.width < 4 || raw.height < 4) {
      setSpot(null)
      return
    }
    const pad = step.target === 'sim-canvas' ? 0 : 6
    const vw = window.innerWidth
    const vh = window.innerHeight
    const left = Math.max(2, raw.left - pad)
    const top = Math.max(2, raw.top - pad)
    const right = Math.min(vw - 2, raw.right + pad)
    const bottom = Math.min(vh - 2, raw.bottom + pad)
    setSpot({
      left,
      top,
      right,
      bottom,
      width: Math.max(8, right - left),
      height: Math.max(8, bottom - top),
    })
  }, [step])

  // Open side rails required by the active coachmark step.
  useEffect(() => {
    if (!step) return
    if (step.requiresLeftRail) setLeftOpen(true)
    if (step.requiresRightRail) setRightOpen(true)
  }, [step, setLeftOpen, setRightOpen])

  useLayoutEffect(() => {
    if (!step) return
    measureTarget()
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`)
    const ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measureTarget) : null
    if (ro && el) ro.observe(el)

    // Re-measure after side rail slide transitions (200ms) settle.
    const t1 = window.setTimeout(measureTarget, 70)
    const t2 = window.setTimeout(measureTarget, 240)
    window.addEventListener('resize', measureTarget)

    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.removeEventListener('resize', measureTarget)
      ro?.disconnect()
    }
  }, [step, measureTarget])

  useLayoutEffect(() => {
    if (!cardRef.current || !step) return
    const rect = cardRef.current.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      setCardSize((prev) =>
        Math.abs(prev.w - rect.width) > 2 || Math.abs(prev.h - rect.height) > 2
          ? { w: rect.width, h: rect.height }
          : prev,
      )
    }
  }, [step, tourStepIndex, manifests.length])

  useEffect(() => {
    if (!activeTour || steps.length === 0) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        closeTour(true)
        return
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        e.stopPropagation()
        nextTourStep(steps.length)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        e.stopPropagation()
        prevTourStep()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [activeTour, steps.length, closeTour, nextTourStep, prevTourStep])

  if (!activeTour || !step) return null

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900
  const gap = 14

  let cardLeft = vw / 2 - cardSize.w / 2
  let cardTop = 80

  if (spot) {
    switch (step.placement) {
      case 'right': {
        const candidateLeft = spot.right + gap
        if (candidateLeft + cardSize.w <= vw - 12) {
          cardLeft = candidateLeft
          cardTop = spot.top - 6
        } else {
          cardLeft = vw / 2 - cardSize.w / 2
          cardTop = spot.bottom + gap
        }
        break
      }
      case 'left': {
        const candidateLeft = spot.left - gap - cardSize.w
        if (candidateLeft >= 12) {
          cardLeft = candidateLeft
          cardTop = Math.max(72, spot.top + 12)
        } else {
          cardLeft = vw / 2 - cardSize.w / 2
          cardTop = 76
        }
        break
      }
      case 'top': {
        cardLeft = spot.left + spot.width / 2 - cardSize.w / 2
        cardTop = spot.top - gap - cardSize.h
        break
      }
      case 'bottom': {
        cardLeft = spot.left + spot.width / 2 - cardSize.w / 2
        cardTop = spot.bottom + gap
        if (cardTop + cardSize.h > vh - 12) {
          cardTop = spot.top - gap - cardSize.h
        }
        break
      }
      case 'inside-top':
      default: {
        cardLeft = spot.left + spot.width / 2 - cardSize.w / 2
        cardTop = Math.max(72, spot.top + 22)
        break
      }
    }
  }

  cardLeft = Math.max(12, Math.min(cardLeft, Math.max(12, vw - cardSize.w - 12)))
  cardTop = Math.max(60, Math.min(cardTop, Math.max(60, vh - cardSize.h - 12)))

  const isFirst = tourStepIndex <= 0
  const isLast = tourStepIndex >= steps.length - 1
  const currentNum = Math.min(tourStepIndex + 1, steps.length)

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[60]"
      role="dialog"
      aria-modal="false"
      aria-label={step.title}
    >
      {/* 4-Slice Backdrop Scrim keeps the spotlighted target crisp & clickable */}
      {spot ? (
        <>
          {spot.top > 0 && (
            <div
              className="pointer-events-auto fixed left-0 right-0 top-0 bg-[#05080d]/62 backdrop-blur-[1px]"
              style={{ height: spot.top }}
              onClick={() => closeTour(true)}
            />
          )}
          {spot.bottom < vh && (
            <div
              className="pointer-events-auto fixed bottom-0 left-0 right-0 bg-[#05080d]/62 backdrop-blur-[1px]"
              style={{ top: spot.bottom }}
              onClick={() => closeTour(true)}
            />
          )}
          {spot.left > 0 && (
            <div
              className="pointer-events-auto fixed left-0 bg-[#05080d]/62 backdrop-blur-[1px]"
              style={{ top: spot.top, height: spot.height, width: spot.left }}
              onClick={() => closeTour(true)}
            />
          )}
          {spot.right < vw && (
            <div
              className="pointer-events-auto fixed right-0 bg-[#05080d]/62 backdrop-blur-[1px]"
              style={{ top: spot.top, height: spot.height, left: spot.right }}
              onClick={() => closeTour(true)}
            />
          )}

          <div
            className="tour-spotlight-ring pointer-events-none fixed z-[62] rounded-lg border border-[#7ca4cc]/80 transition-all duration-200"
            style={{
              left: spot.left,
              top: spot.top,
              width: spot.width,
              height: spot.height,
            }}
          />
        </>
      ) : (
        <div
          className="pointer-events-auto fixed inset-0 bg-[#05080d]/62 backdrop-blur-[1px]"
          onClick={() => closeTour(true)}
        />
      )}

      {/* Floating Matte Coachmark Card */}
      <div
        ref={cardRef}
        className="rail-surface pointer-events-auto fixed z-[65] w-[332px] max-w-[calc(100vw-24px)] rounded-xl border border-[#7ca4cc]/45 p-4 shadow-2xl transition-[left,top] duration-200"
        style={{ left: cardLeft, top: cardTop }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="font-mono-tech flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-blue-soft)]">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--ink-blue)]" />
            <span>
              {TOUR_BADGE[activeTour]} · {currentNum} / {steps.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => closeTour(true)}
            className="rounded p-0.5 text-[var(--ink-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] cursor-pointer"
            title="가이드 닫기 (Esc)"
            aria-label="가이드 닫기"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="font-display mt-2.5 text-[15px] font-semibold leading-snug text-[var(--ink-primary)]">
          {step.title}
        </h3>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
          {step.body}
        </p>

        {step.hint && (
          <div className="mt-2.5 rounded border border-[#7ca4cc]/35 bg-[#7ca4cc]/10 px-2.5 py-1.5 text-xs font-medium text-[var(--ink-blue-strong)]">
            {step.hint}
          </div>
        )}

        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
          <div className="flex items-center gap-1">
            {steps.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === tourStepIndex
                    ? 'w-4 bg-[#7ca4cc]'
                    : idx < tourStepIndex
                      ? 'w-1.5 bg-[#7ca4cc]/45'
                      : 'w-1.5 bg-[var(--border-strong)]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => closeTour(true)}
              className="rounded px-2 py-1 text-xs font-medium text-[var(--ink-muted)] transition hover:text-[var(--ink-primary)] cursor-pointer"
            >
              건너뛰기
            </button>
            {!isFirst && (
              <button
                type="button"
                onClick={prevTourStep}
                className="flex items-center gap-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>이전</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => nextTourStep(steps.length)}
              className="flex items-center gap-0.5 rounded border border-[#7ca4cc]/50 bg-[#7ca4cc]/18 px-3 py-1 text-xs font-medium text-[var(--ink-blue-strong)] transition hover:bg-[#7ca4cc]/28 cursor-pointer"
            >
              <span>{isLast ? '완료' : '다음'}</span>
              {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
