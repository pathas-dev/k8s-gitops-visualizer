import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'

export function TerminalCommand({ command, label, copyLabel = `${label} 명령 복사`, copyable = true, collapsible = false }: {
  command: string
  label: string
  copyLabel?: string
  copyable?: boolean
  collapsible?: boolean
}) {
  const [feedback, setFeedback] = useState<'copied' | 'error' | null>(null)

  useEffect(() => {
    if (feedback !== 'copied') return
    const timer = window.setTimeout(() => setFeedback(null), 2000)
    return () => window.clearTimeout(timer)
  }, [feedback])

  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      setFeedback('copied')
    } catch {
      setFeedback('error')
    }
  }

  const codeBlock = (
    <pre tabIndex={0} aria-label={label} className="font-mono-tech hud-scroll max-h-64 overflow-y-auto border-t border-[var(--border-hairline)] px-3 py-2.5 text-xs leading-relaxed whitespace-pre-wrap text-[var(--ink-green-soft)] wrap-anywhere"><code>{command}</code></pre>
  )

  return (
    <div className="mt-2 min-w-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)]">
      <div className="flex items-center justify-between gap-2 px-3 py-1">
        <span className="min-w-0 text-xs font-medium text-[var(--ink-secondary)] wrap-anywhere">{label}</span>
        {copyable && (
          <button
            type="button"
            onClick={copy}
            aria-label={copyLabel}
            className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded px-2 text-xs font-medium text-[var(--ink-blue-soft)] hover:bg-[var(--bg-elevated)] sm:min-h-8"
          >
            {feedback === 'copied' ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
            {feedback === 'copied' ? '복사됨' : '복사'}
          </button>
        )}
      </div>
      {collapsible ? (
        <details open={feedback === 'error' || undefined}>
          <summary className="min-h-9 cursor-pointer border-t border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--ink-secondary)]">명령 전체 보기</summary>
          {codeBlock}
        </details>
      ) : codeBlock}
      <span role="status" className={feedback === 'error' ? 'block px-3 py-2 text-xs text-[var(--ink-red-soft)]' : 'sr-only'}>
        {feedback === 'copied' ? '클립보드에 복사했습니다.' : feedback === 'error' ? '자동 복사가 실패했습니다. 내용을 선택해 직접 복사하세요.' : ''}
      </span>
    </div>
  )
}
