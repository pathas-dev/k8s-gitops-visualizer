import { CodeBlock } from './CodeBlock'

export function TerminalCommand({ command, language = 'Shell', ...props }: {
  command: string
  label: string
  language?: 'Shell' | 'PowerShell'
  showLabel?: boolean
  collapsible?: boolean
}) {
  return <CodeBlock code={command} language={language} {...props} />
}
