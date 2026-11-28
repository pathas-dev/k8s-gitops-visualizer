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
      <ol aria-label="요청 경로" className="hud-scroll font-mono-tech mt-1 flex items-center gap-1.5 overflow-x-auto whitespace-nowrap text-[11px] text-[var(--ink-secondary)]">
        {trace.hops.map((hop, index) => {
          const nodeId = trace.nodeIds[index]
          return (
            <li key={index} className="flex shrink-0 items-center gap-1.5">
              {index > 0 && <span aria-hidden="true" className="text-[var(--ink-muted)]">→</span>}
              {nodeId ? (
                <button type="button" onClick={() => onSelectNode(nodeId)} className="cursor-pointer rounded px-0.5 py-0.5 underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--ink-primary)]">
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
