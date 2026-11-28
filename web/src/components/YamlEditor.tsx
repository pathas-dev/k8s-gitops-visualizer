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
          <FileCode2 className="h-3.5 w-3.5 text-[#49b3f2]" />
          <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
            YAML 에디터
          </span>
          {dirty && (
            <span className="font-mono-tech rounded border border-[#e8a838]/40 bg-[#e8a838]/12 px-1.5 py-0.2 text-[9.5px] text-[#e8a838]">
              수정됨
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopy}
            className="flex h-6 items-center gap-1 rounded px-1.5 text-[10.5px] text-[var(--ink-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] cursor-pointer"
            title="YAML 복사"
          >
            {copied ? (
              <Check className="h-3 w-3 text-[#2ec28b]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </button>

          {dirty && (
            <button
              type="button"
              onClick={onRevert}
              className="flex h-6 items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 text-[10.5px] text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
              title="편집 취소"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>되돌리기</span>
            </button>
          )}

          <button
            type="button"
            onClick={onApply}
            disabled={Boolean(errorMessage)}
            className={`font-mono-tech flex h-6 items-center gap-1 rounded border px-2 text-[10.5px] font-medium transition cursor-pointer disabled:opacity-40 ${
              dirty
                ? 'border-[#49b3f2]/55 bg-[#49b3f2]/20 text-[#8fd3ff] hover:bg-[#49b3f2]/30'
                : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
            title="YAML 변경사항 3D 클러스터에 적용 (⌘/Ctrl + Enter)"
          >
            <span>적용</span>
            <span className="text-[9.5px] opacity-75">⌘↵</span>
          </button>
        </div>
      </div>

      {/* Scroll-Synchronized Line Gutter + Highlighted Pre + Transparent Textarea */}
      <div className="well-surface relative flex min-h-0 flex-1 overflow-hidden">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="font-mono-tech w-9 shrink-0 overflow-hidden border-r border-[var(--border-hairline)] py-3 pr-2 text-right text-[10.5px] leading-[1.62] select-none"
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1
            const isErr = errorLine === lineNum
            return (
              <div
                key={lineNum}
                className={
                  isErr
                    ? 'font-semibold text-[#ea5b65]'
                    : 'text-[oklch(0.46_0.015_245)]'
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
            className="font-mono-tech pointer-events-none absolute inset-0 m-0 overflow-hidden px-3 py-3 text-[11.5px] leading-[1.62] whitespace-pre text-[var(--ink-primary)]"
          >
            {lines.map((line, idx) => {
              const lineNum = idx + 1
              const isErr = errorLine === lineNum
              return (
                <div
                  key={lineNum}
                  className={isErr ? 'bg-[#ea5b65]/18' : undefined}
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
            className="hud-scroll font-mono-tech relative z-10 h-full w-full resize-none overflow-auto border-0 bg-transparent px-3 py-3 text-[11.5px] leading-[1.62] whitespace-pre text-transparent caret-[#49b3f2] outline-none selection:bg-[#49b3f2]/25"
          />
        </div>
      </div>

      {/* Inline YAML Error Strip */}
      {errorMessage && (
        <div className="flex items-start gap-2 border-t border-[#ea5b65]/35 bg-[#ea5b65]/10 px-3.5 py-2 text-[11px] text-[#f29aa0]">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ea5b65]" />
          <span className="leading-snug">
            {errorLine ? `L${errorLine}: ` : ''}
            {errorMessage}
          </span>
        </div>
      )}
    </div>
  )
}
