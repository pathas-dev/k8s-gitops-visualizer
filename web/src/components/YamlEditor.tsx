import { useRef, useState, type KeyboardEvent } from 'react'
import { AlertCircle, Check, Copy, FileCode2, RotateCcw } from 'lucide-react'
import { highlightYamlLine } from './YamlCode'

interface YamlEditorProps {
  value: string
  dirty: boolean
  errorLine?: number
  errorMessage?: string | null
  onChange: (nextValue: string) => void
  onApply: () => void
  onRevert: () => void
}

export function YamlEditor({
  value,
  dirty,
  errorLine,
  errorMessage,
  onChange,
  onApply,
  onRevert,
}: YamlEditorProps) {
  const [copied, setCopied] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const preRef = useRef<HTMLPreElement>(null)
  const gutterRef = useRef<HTMLDivElement>(null)

  const lines = value.split('\n')

  const syncScroll = () => {
    const ta = textareaRef.current
    if (!ta) return
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop
      preRef.current.scrollLeft = ta.scrollLeft
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop
    }
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault()
      onApply()
      return
    }

    if (e.key === 'Tab') {
      e.preventDefault()
      const ta = e.currentTarget
      const start = ta.selectionStart
      const end = ta.selectionEnd
      const next = `${value.slice(0, start)}  ${value.slice(end)}`
      onChange(next)
      window.requestAnimationFrame(() => {
        ta.selectionStart = start + 2
        ta.selectionEnd = start + 2
      })
    }
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col border-b border-[var(--border-hairline)]">
      {/* Editor Toolbar */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-3.5 py-2">
        <div className="flex items-center gap-1.5">
          <FileCode2 className="h-4 w-4 text-[#7ca4cc]" />
          <span className="text-xs font-medium text-[var(--ink-secondary)]">
            YAML 에디터
          </span>
          {dirty && (
            <span className="font-mono-tech rounded border border-[#c89f5d]/40 bg-[#c89f5d]/12 px-1.5 py-0.5 text-[10.5px] text-[#dfc292]">
              수정됨
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            className="flex h-7 items-center gap-1 rounded px-2 text-xs text-[var(--ink-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] cursor-pointer"
            title="YAML 복사"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#6ca88e]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>

          {dirty && (
            <button
              type="button"
              onClick={onRevert}
              className="flex h-7 items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 text-xs text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
              title="편집 취소"
            >
              <RotateCcw className="h-3 w-3" />
              <span>되돌리기</span>
            </button>
          )}

          <button
            type="button"
            onClick={onApply}
            disabled={Boolean(errorMessage)}
            className={`font-mono-tech flex h-7 items-center gap-1 rounded border px-2.5 text-xs font-medium transition cursor-pointer disabled:opacity-40 ${
              dirty
                ? 'border-[#7ca4cc]/55 bg-[#7ca4cc]/18 text-[#d4e3f2] hover:bg-[#7ca4cc]/28'
                : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
            title="YAML 변경사항 3D 클러스터에 적용 (⌘/Ctrl + Enter)"
          >
            <span>적용</span>
            <span className="text-[11px] opacity-75">⌘↵</span>
          </button>
        </div>
      </div>

      {/* Scroll-Synchronized Line Gutter + Highlighted Pre + Transparent Textarea */}
      <div className="well-surface relative flex min-h-0 flex-1 overflow-hidden">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="font-mono-tech w-10 shrink-0 overflow-hidden border-r border-[var(--border-hairline)] py-3 pr-2.5 text-right text-[11.5px] leading-[1.68] select-none"
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1
            const isErr = errorLine === lineNum
            return (
              <div
                key={lineNum}
                className={
                  isErr
                    ? 'font-semibold text-[#c97074]'
                    : 'text-[oklch(0.50_0.008_255)]'
                }
              >
                {lineNum}
              </div>
            )
          })}
        </div>

        <div className="relative min-w-0 flex-1 overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            style={{ tabSize: 2 }}
            className="font-mono-tech pointer-events-none absolute inset-0 m-0 overflow-hidden px-3 py-3 text-[12.5px] leading-[1.68] whitespace-pre text-[var(--ink-primary)]"
          >
            {lines.map((line, idx) => {
              const lineNum = idx + 1
              const isErr = errorLine === lineNum
              return (
                <div
                  key={lineNum}
                  className={isErr ? 'bg-[#c97074]/18' : undefined}
                >
                  {line.length > 0 ? highlightYamlLine(line) : ' '}
                </div>
              )
            })}
            {value.endsWith('\n') ? ' ' : ''}
          </pre>

          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label="Kubernetes Manifest YAML 편집기"
            style={{ tabSize: 2 }}
            className="hud-scroll font-mono-tech relative z-10 h-full w-full resize-none overflow-auto border-0 bg-transparent px-3 py-3 text-[12.5px] leading-[1.68] whitespace-pre text-transparent caret-[#9ab8d8] outline-none selection:bg-[#7ca4cc]/25"
          />
        </div>
      </div>

      {/* Inline YAML Error Strip */}
      {errorMessage && (
        <div className="flex items-start gap-2 border-t border-[#c97074]/35 bg-[#c97074]/10 px-3.5 py-2 text-xs text-[#dfa5a8]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c97074]" />
          <span className="leading-snug">
            {errorLine ? `L${errorLine}: ` : ''}
            {errorMessage}
          </span>
        </div>
      )}
    </div>
  )
}
