import { Fragment } from 'react'

function renderValueToken(raw: string) {
  const trimmed = raw.trim()
  if (!trimmed) return <span>{raw}</span>

  // Trailing comma support for JSON-formatted live snapshots
  const hasComma = trimmed.endsWith(',')
  const core = hasComma ? trimmed.slice(0, -1) : trimmed
  const suffix = hasComma ? <span className="yaml-punct">,</span> : null

  if (/^(true|false|null|\d+(\.\d+)?)$/.test(core)) {
    return (
      <>
        <span className="yaml-number">{core}</span>
        {suffix}
      </>
    )
  }

  if (core === '{' || core === '}' || core === '[' || core === ']' || core === '{}' || core === '[]') {
    return (
      <>
        <span className="yaml-punct">{core}</span>
        {suffix}
      </>
    )
  }

  return (
    <>
      <span className="yaml-string">{core}</span>
      {suffix}
    </>
  )
}

export function highlightYamlLine(line: string) {
  if (/^\s*#/.test(line)) {
    return <span className="yaml-comment">{line}</span>
  }

  const leadingMatch = line.match(/^(\s*)(.*)$/)
  const indent = leadingMatch?.[1] ?? ''
  const body = leadingMatch?.[2] ?? ''

  if (!body) return <span>{line}</span>

  // YAML list prefix "- "
  let listPrefix = ''
  let rest = body
  if (rest.startsWith('- ')) {
    listPrefix = '- '
    rest = rest.slice(2)
  } else if (rest === '-') {
    return (
      <>
        <span>{indent}</span>
        <span className="yaml-punct">-</span>
      </>
    )
  }

  // JSON key: value or YAML key: value
  const kvMatch = rest.match(/^("?[A-Za-z0-9_./-]+"?)(\s*:\s*)(.*)$/)
  if (kvMatch) {
    const [, key, colon, val] = kvMatch
    return (
      <>
        <span>{indent}</span>
        {listPrefix && <span className="yaml-punct">{listPrefix}</span>}
        <span className="yaml-key">{key}</span>
        <span className="yaml-punct">{colon}</span>
        {val ? renderValueToken(val) : null}
      </>
    )
  }

  return (
    <>
      <span>{indent}</span>
      {listPrefix && <span className="yaml-punct">{listPrefix}</span>}
      {renderValueToken(rest)}
    </>
  )
}

export function YamlCode({ code }: { code: string }) {
  const lines = code.split('\n')

  return (
    <pre className="hud-scroll font-mono-tech min-h-0 flex-1 overflow-auto p-3 text-[11px] leading-[1.58] text-[var(--ink-primary)]">
      <code>
        {lines.map((line, index) => (
          <Fragment key={index}>
            <div className="flex min-w-max">
              <span className="mr-3 w-6 shrink-0 select-none text-right text-[10px] text-[oklch(0.46_0.015_245)]">
                {index + 1}
              </span>
              <span className="whitespace-pre">{highlightYamlLine(line)}</span>
            </div>
          </Fragment>
        ))}
      </code>
    </pre>
  )
}
