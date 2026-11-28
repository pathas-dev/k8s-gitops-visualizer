import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getYamlFields, type YamlField } from '../data/yamlFieldHelp'

interface TooltipTarget {
  field: YamlField
  element: HTMLElement
}

export function useYamlTooltip(code: string) {
  const fields = useMemo(() => getYamlFields(code), [code])
  const [target, setTarget] = useState<TooltipTarget | null>(null)
  const id = useId()
  const hideTimer = useRef<number | undefined>(undefined)
  const cancelHide = () => window.clearTimeout(hideTimer.current)
  const hide = () => {
    cancelHide()
    setTarget(null)
  }
  const hideOnLeave = () => {
    cancelHide()
    hideTimer.current = window.setTimeout(() => setTarget(null), 200)
  }
  const show = (field: YamlField, element: HTMLElement) => {
    cancelHide()
    setTarget((previous) => previous?.field === field && previous.element === element
      ? previous
      : { field, element })
  }

  useEffect(() => {
    setTarget(null)
    return () => window.clearTimeout(hideTimer.current)
  }, [fields])

  useEffect(() => {
    if (!target) return
    const dismiss = () => setTarget(null)
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      dismiss()
    }
    window.addEventListener('keydown', onEscape, true)
    window.addEventListener('resize', dismiss)
    window.addEventListener('scroll', dismiss, true)
    return () => {
      window.removeEventListener('keydown', onEscape, true)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('scroll', dismiss, true)
    }
  }, [target])

  return {
    fields,
    target,
    show,
    hide,
    hideOnLeave,
    id,
    tooltip: target && <YamlTooltip id={id} target={target} onEnter={cancelHide} onLeave={hideOnLeave} />,
  }
}

export type YamlTooltipController = ReturnType<typeof useYamlTooltip>

function YamlTooltip({ id, target, onEnter, onLeave }: {
  id: string
  target: TooltipTarget
  onEnter: () => void
  onLeave: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { field, element } = target

  useLayoutEffect(() => {
    const tooltip = ref.current
    if (!tooltip) return
    const anchor = element.getBoundingClientRect()
    const bounds = tooltip.getBoundingClientRect()
    const below = anchor.bottom + 8
    const top = below + bounds.height <= window.innerHeight - 8
      ? below
      : Math.max(8, anchor.top - bounds.height - 8)
    const left = Math.max(8, Math.min(anchor.left, window.innerWidth - bounds.width - 8))
    tooltip.style.left = `${left}px`
    tooltip.style.top = `${top}px`
  }, [target])

  return createPortal(
    <div
      id={id}
      ref={ref}
      role="tooltip"
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      className="fixed left-0 top-0 z-[75] w-[20rem] max-w-[calc(100vw-16px)] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-label)] px-3 py-2.5 text-[13px] leading-relaxed text-[var(--ink-secondary)] shadow-lg whitespace-normal"
    >
      <div className="font-mono-tech break-all text-xs font-semibold text-[var(--yaml-key)]">{field.path}</div>
      {field.value && (
        <div className="mt-1 flex items-baseline gap-2 text-xs">
          <span className="shrink-0 text-[var(--ink-muted)]">현재 값</span>
          <code className="font-mono-tech break-all text-[var(--ink-primary)]">{field.value}</code>
        </div>
      )}
      <p className="mt-1">{field.description}</p>
    </div>,
    document.body,
  )
}
