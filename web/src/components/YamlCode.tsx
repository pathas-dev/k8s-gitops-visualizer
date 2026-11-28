import { Fragment } from 'react'
import type { YamlField } from '../data/yamlFieldHelp'
import { useYamlTooltip, type YamlTooltipController } from './YamlTooltip'

function renderValueToken(raw: string) {
  const trimmed = raw.trim()
  if (!trimmed) return <span>{raw}</span>
  const before = raw.slice(0, raw.indexOf(trimmed))
  const after = raw.slice(before.length + trimmed.length)

  // Trailing comma support for JSON-formatted live snapshots
  const hasComma = trimmed.endsWith(',')
  const core = hasComma ? trimmed.slice(0, -1) : trimmed
  const suffix = hasComma ? <span className="yaml-punct">,</span> : null

  if (/^(true|false|null|\d+(\.\d+)?)$/.test(core)) {
    return (
      <>
        {before}
        <span className="yaml-number">{core}</span>
        {suffix}{after}
      </>
    )
  }

  if (core === '{' || core === '}' || core === '[' || core === ']' || core === '{}' || core === '[]') {
    return (
      <>
        {before}
        <span className="yaml-punct">{core}</span>
        {suffix}{after}
      </>
    )
  }

  return (
    <>
      {before}
      <span className="yaml-string">{core}</span>
      {suffix}{after}
    </>
  )
}

export function highlightYamlLine(
  line: string,
  fields?: YamlField[],
  help?: YamlTooltipController,
) {
  if (fields?.length) {
    const tail = line.slice(fields[fields.length - 1].end)
    const [, colon, value] = tail.match(/^(\s*:\s*)(.*)$/) ?? []
    return (
      <>
        {fields.map((field, index) => (
          <Fragment key={field.start}>
            {index === 0 ? line.slice(0, field.start) : renderValueToken(line.slice(fields[index - 1].end, field.start))}
            {help ? (
              <button
                type="button"
                className="yaml-key yaml-key-help"
                aria-describedby={help.target?.field === field ? help.id : undefined}
                onPointerEnter={(event) => help.show(field, event.currentTarget)}
                onPointerLeave={help.hideOnLeave}
                onFocus={(event) => help.show(field, event.currentTarget)}
                onBlur={help.hide}
                onClick={(event) => help.show(field, event.currentTarget)}
              >
                {line.slice(field.start, field.end)}
              </button>
            ) : (
              <span className="yaml-key yaml-key-help" data-yaml-key={index}>{line.slice(field.start, field.end)}</span>
            )}
          </Fragment>
        ))}
        {colon ? <><span className="yaml-punct">{colon}</span>{renderValueToken(value)}</> : tail}
      </>
    )
  }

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
  const help = useYamlTooltip(code)

  return (
    <pre className="hud-scroll font-mono-tech min-h-0 flex-1 overflow-auto p-3 text-[12.5px] leading-[1.68] text-[var(--ink-primary)]">
      <code>
        {lines.map((line, index) => (
          <Fragment key={index}>
            <div className="flex min-w-max">
              <span className="mr-3.5 w-7 shrink-0 select-none text-right text-[11.5px] text-[var(--ink-line)]">
                {index + 1}
              </span>
              <span className="whitespace-pre">{highlightYamlLine(line, help.fields[index], help)}</span>
            </div>
          </Fragment>
        ))}
      </code>
      {help.tooltip}
    </pre>
  )
}
