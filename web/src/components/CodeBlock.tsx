import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import { highlightYamlLine } from './YamlCode'

type CodeLanguage = 'Shell' | 'PowerShell' | 'YAML' | 'Helm' | 'JavaScript' | 'Markdown'

// shortcut: highlight common tokens per line. Use a shell grammar for nested or multiline syntax.
const SHELL_TOKENS = /(?<comment>(?<!\S)#.*)|(?<quoted>'[^']*'|"(?:\\.|[^"\\])*")|(?<flag>(?<!\S)--?[A-Za-z][\w-]*)|(?<operator>&&|\|\||<<-?|>>?|[|;<])|(?<command>^\s*[\w./][\w./-]*(?=\s|$))/g

function highlightShellLine(line: string) {
  const parts: ReactNode[] = []
  let offset = 0

  for (const match of line.matchAll(SHELL_TOKENS)) {
    const { comment, quoted, flag, command } = match.groups ?? {}
    const color = comment ? 'text-[var(--ink-muted)]'
      : quoted ? 'text-[var(--ink-green-soft)]'
      : flag ? 'text-[var(--ink-sand-soft)]'
      : command ? 'font-semibold text-[var(--ink-blue-soft)]'
      : 'text-[var(--ink-secondary)]'

    parts.push(line.slice(offset, match.index), <span key={match.index} className={color}>{match[0]}</span>)
    offset = match.index + match[0].length
  }

  parts.push(line.slice(offset))
  return parts
}

export function CodeBlock({ code, label, language, showLabel = true, collapsible = false }: {
  code: string
  label: string
  language?: CodeLanguage
  showLabel?: boolean
  collapsible?: boolean
}) {
  const [feedback, setFeedback] = useState<'copied' | 'error' | null>(null)
  const details = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    if (feedback !== 'copied') return
    const timer = window.setTimeout(() => setFeedback(null), 2000)
    return () => window.clearTimeout(timer)
  }, [feedback])

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setFeedback('copied')
    } catch {
      if (details.current) details.current.open = true
      setFeedback('error')
    }
  }

  const lines = code.replace(/\n$/, '').split('\n')
  const numbered = lines.length > 1
  const hasTrailingNewline = code.endsWith('\n')
  const highlightLine = language === 'Shell' || language === 'PowerShell' ? highlightShellLine
    : language === 'YAML' || language === 'Helm' ? highlightYamlLine
    : (line: string) => line

  const codeBlock = (
    <pre
      role="region"
      aria-label={label}
      tabIndex={0}
      className="font-mono-tech hud-scroll max-h-64 overflow-auto border-t border-[var(--border-hairline)] px-3 py-2.5 text-[13px] leading-[1.65] whitespace-pre-wrap text-[var(--ink-primary)] wrap-anywhere focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-signal)]"
    >
      <code className="relative block" style={numbered ? { marginInlineStart: `${String(lines.length).length + 2}ch` } : undefined}>
        {lines.map((line, index) => (
          <Fragment key={index}>
            {numbered && (
              <span
                aria-hidden="true"
                data-line={index + 1}
                className="pointer-events-none absolute right-full mr-[1.5ch] whitespace-nowrap select-none text-[var(--ink-line)] before:content-[attr(data-line)]"
              />
            )}
            {highlightLine(line)}
            {(index < lines.length - 1 || hasTrailingNewline) && '\n'}
          </Fragment>
        ))}
      </code>
    </pre>
  )

  return (
    <div className="mt-2 min-w-0 overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)]">
      <div className="flex items-center gap-2.5 bg-[var(--bg-rail)] py-0.5 pr-1.5 pl-3">
        {language && <span className="font-mono-tech text-xs font-semibold text-[var(--ink-secondary)]">{language}</span>}
        {showLabel && (
          <span className="min-w-0 text-xs text-[var(--ink-secondary)] wrap-anywhere">{label}</span>
        )}
        <button
          type="button"
          onClick={copy}
          aria-label={`${label} 복사`}
          className="ml-auto inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded px-2 text-xs font-medium text-[var(--ink-blue-soft)] hover:bg-[var(--bg-elevated)] focus-visible:-outline-offset-2 sm:min-h-8"
        >
          {feedback === 'copied' ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
          {feedback === 'copied' ? '복사됨' : '복사'}
        </button>
      </div>
      {collapsible ? (
        <details ref={details}>
          <summary className="min-h-9 cursor-pointer border-t border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-signal)]">전체 보기</summary>
          {codeBlock}
        </details>
      ) : codeBlock}
      <span role="status" className={feedback === 'error' ? 'block px-3 py-2 text-xs text-[var(--ink-red-soft)]' : 'sr-only'}>
        {feedback === 'copied' ? '클립보드에 복사했습니다.' : feedback === 'error' ? '자동 복사가 실패했습니다. 내용을 선택해 직접 복사하세요.' : ''}
      </span>
    </div>
  )
}
