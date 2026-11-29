import type { CurlTraceResult } from '../engine/requestTrace'

export function RequestTrace({ trace, onSelectNode }: {
  trace: CurlTraceResult
  onSelectNode: (id: string) => void
}) {
  return (
    <div aria-live="polite" className="well-surface mt-2.5 rounded border border-[var(--border-hairline)] px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={`font-mono-tech rounded px-1.5 py-0.5 font-semibold ${trace.ok
          ? 'bg-[#6ca88e]/16 text-[var(--ink-green-soft)]'
          : 'bg-[#c97074]/16 text-[var(--ink-red-soft)]'}`}>
          HTTP {trace.statusCode}
        </span>
        <code className="font-mono-tech text-[var(--ink-primary)]">GET {trace.path}</code>
        <span className="text-[var(--ink-secondary)]">{trace.detail}</span>
      </div>
      <ol aria-label="요청 경로" className="hud-scroll font-mono-tech mt-1 flex flex-col items-start gap-1 text-xs text-[var(--ink-secondary)] sm:flex-row sm:items-center sm:overflow-x-auto sm:whitespace-nowrap sm:text-[11px]">
        {trace.hops.map((hop, index) => {
          const nodeId = trace.nodeIds[index]
          return (
            <li key={index} className="flex max-w-full shrink-0 items-center gap-1.5 sm:max-w-none">
              {index > 0 && <span aria-hidden="true" className="shrink-0 text-[var(--ink-muted)]"><span className="sm:hidden">↓</span><span className="hidden sm:inline">→</span></span>}
              {nodeId ? (
                <button type="button" onClick={() => onSelectNode(nodeId)} className="min-w-0 cursor-pointer rounded px-0.5 py-1 text-left underline decoration-[var(--border-strong)] underline-offset-2 [overflow-wrap:anywhere] hover:text-[var(--ink-primary)] sm:py-0.5">
                  {hop}
                </button>
              ) : <span>{hop}</span>}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
