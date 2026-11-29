import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Check,
  Copy,
  FileCode2,
  GitMerge,
  Layers,
  Plus,
} from 'lucide-react'
import {
  INFRASTRUCTURE_CHECKS,
  MANIFEST_GUIDE_ITEMS,
  UNIVERSAL_SECTIONS,
  type FieldCategory,
} from '../data/manifestGuide'
import { useClusterStore } from '../store/useClusterStore'
import { useSimulationStore } from '../store/useSimulationStore'
import type { ResourceKind } from '../types/topology'
import { ManifestArchitectureMap } from './ManifestArchitectureMap'
import { ContainerImageGuide } from './ContainerImageGuide'
import { EcosystemGuide } from './EcosystemGuide'
import { NetworkFlowGuide } from './NetworkFlowGuide'
import { TerminalCommand } from './TerminalCommand'
import { highlightYamlLine } from './YamlCode'
import { useYamlTooltip } from './YamlTooltip'

const CATEGORY_STYLE: Record<FieldCategory, string> = {
  식별: 'border-[#7ca4cc]/35 bg-[#7ca4cc]/10 text-[var(--ink-blue-soft)]',
  '연결 고리': 'border-[#6ca88e]/35 bg-[#6ca88e]/10 text-[var(--ink-green-soft)]',
  '배포 전략': 'border-[#b3a188]/35 bg-[#b3a188]/10 text-[var(--ink-sand-soft)]',
  안정성: 'border-[#6ca88e]/35 bg-[#6ca88e]/10 text-[var(--ink-green-soft)]',
  스케일링: 'border-[#c89f5d]/35 bg-[#c89f5d]/10 text-[var(--ink-amber-soft)]',
  '설정 주입': 'border-[#b3a188]/35 bg-[#b3a188]/10 text-[var(--ink-sand-soft)]',
  'GitOps 정책': 'border-[#7ca4cc]/35 bg-[#7ca4cc]/10 text-[var(--ink-blue-soft)]',
}

export function ManifestGuideView() {
  const { guideResourceId, scenarios, setGuideResourceId, openScenarioInTopology, setActiveView } =
    useClusterStore()
  const addRawManifest = useSimulationStore((s) => s.addRawManifest)
  const [copied, setCopied] = useState(false)

  const item =
    MANIFEST_GUIDE_ITEMS.find((m) => m.id === guideResourceId) ?? MANIFEST_GUIDE_ITEMS[2]
  const relatedScenario = scenarios.find((scenario) => scenario.id === item.relatedScenarioId)

  const [selectedAnnId, setSelectedAnnId] = useState<string>(
    () => item.annotations[0]?.id ?? '',
  )

  useEffect(() => {
    setSelectedAnnId(item.annotations[0]?.id ?? '')
  }, [item.id, item.annotations])

  const activeAnn =
    item.annotations.find((a) => a.id === selectedAnnId) ?? item.annotations[0]

  const yamlLines = item.yaml.split('\n')
  const help = useYamlTooltip(item.yaml)

  const handleSelectResource = (id: ResourceKind) => {
    setGuideResourceId(id)
  }

  const handleCopyYaml = async () => {
    await navigator.clipboard.writeText(item.yaml)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }

  return (
    <div className="hud-scroll fixed inset-0 top-[var(--app-header-height)] overflow-y-auto bg-[var(--bg-void)]">
      <div className="mx-auto max-w-[1380px] space-y-6 px-5 py-6 sm:px-8">
        {/* Section 1: Big-Picture Architecture + Universal 4+1 Manifest Structure */}
        <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)]">
          <div className="border-b border-[var(--border-hairline)] px-6 py-5">
            <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--ink-primary)] sm:text-[19px]">
              Kubernetes 리소스 전체 그림 &amp; 설정 파일(YAML) 해부
            </h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
              리소스를 선택해 연결 관계를 확인하고, YAML 키를 누르거나 포커스하면 현재 값의 역할을 볼 수 있습니다.
            </p>
            <div className="mt-2 flex flex-wrap gap-4">
              <button type="button" onClick={() => {
                const flow = document.getElementById('network-flow')
                flow?.focus({ preventScroll: true })
                flow?.scrollIntoView({ block: 'start' })
              }} className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--ink-green-soft)] underline underline-offset-4">
                Kubernetes 네트워크 흐름 보기
              </button>
              <button type="button" onClick={() => {
                const eco = document.getElementById('ecosystem-guide')
                eco?.focus({ preventScroll: true })
                eco?.scrollIntoView({ block: 'start' })
              }} className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--ink-blue-soft)] underline underline-offset-4">
                실무 도구 지도 · YAML/Kustomize/Helm · Compose 매핑 보기
              </button>
            </div>
            <div className="font-mono-tech mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--ink-secondary)]">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#6ca88e]" />
                트래픽 · 실행 (Ingress / Service / Pod)
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#b3a188]" />
                소유 관계와 설정 참조
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#a996c1]" />
                자격 증명 · 스토리지 (Secret / PVC)
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#7ca4cc]" />
                GitOps (Argo CD)
              </span>
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#c89f5d]" />
                오토스케일 (HPA)
              </span>
            </div>
          </div>

          <div className="border-b border-[var(--border-hairline)] px-4 py-4 sm:px-6">
            <div aria-label="리소스 선택" role="group" className="flex flex-wrap items-center gap-1.5">
              {MANIFEST_GUIDE_ITEMS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={entry.id === item.id}
                  aria-controls="guide-resource-summary"
                  onClick={() => handleSelectResource(entry.id)}
                  className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)] aria-pressed:border-[var(--border-strong)] aria-pressed:bg-[var(--bg-selection)] aria-pressed:text-[var(--ink-primary)]"
                >
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: entry.accent }} />
                  {entry.kind}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              <p id="guide-resource-summary" aria-live="polite" className="text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                <strong className="text-[var(--ink-primary)]">{item.kind}</strong>{' · '}{item.tagline}
              </p>
              <button type="button" onClick={() => {
                const details = document.getElementById('guide-resource-details')
                details?.focus({ preventScroll: true })
                details?.scrollIntoView({ block: 'start' })
              }} className="min-h-9 cursor-pointer text-xs font-medium text-[var(--ink-blue-soft)] underline underline-offset-4">
                선택한 리소스의 YAML 보기
              </button>
            </div>
          </div>

          <details open={window.matchMedia('(min-width: 48rem)').matches} className="px-4 sm:px-6">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-[var(--ink-primary)]">전체 구조도</summary>
            <div className="pb-5">
              <ManifestArchitectureMap selectedId={item.id} onSelect={handleSelectResource} />
            </div>
          </details>

          {/* Universal K8s YAML 4+1 Anatomy Strip */}
          <div className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] md:grid-cols-5 md:divide-x md:divide-y-0">
            {UNIVERSAL_SECTIONS.map((sec) => (
              <div key={sec.key} className="px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: sec.accent }}
                  />
                  <code
                    className="font-mono-tech text-xs font-semibold"
                    style={{ color: `color-mix(in oklch, ${sec.accent} var(--ink-mix), var(--ink-primary))` }}
                  >
                    {sec.key}
                  </code>
                </div>
                <div className="mt-1 text-[13px] font-semibold text-[var(--ink-primary)]">
                  {sec.role}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                  {sec.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Section 2: Split Interactive Blueprint (Left) + Annotated YAML Explorer (Right) */}
        <section id="guide-resource-details" tabIndex={-1} className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-12">
          {/* Left Column: Structural Wrapping & Design Rationale */}
          <div className="flex flex-col rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)] lg:col-span-5">
            {/* Resource Header */}
            <div className="border-b border-[var(--border-hairline)] px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="font-mono-tech rounded border px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    color: `color-mix(in oklch, ${item.accent} var(--ink-mix), var(--ink-primary))`,
                    borderColor: `${item.accent}45`,
                    backgroundColor: `${item.accent}14`,
                  }}
                >
                  {item.apiVersion}
                </span>
                <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                  {item.controlledBy.length > 0 ? `상위: ${item.controlledBy.join(', ')}` : 'Root Spec'}
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2.5">
                <h3 className="font-display text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
                  {item.kind}
                </h3>
                <span className="text-[13.5px] font-medium text-[var(--ink-secondary)]">
                  {item.koreanTitle}
                </span>
              </div>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
                {item.tagline}
              </p>
            </div>

            {(item.id === 'pod' || item.id === 'deployment') && <ContainerImageGuide />}

            {(item.id === 'configmap' || item.id === 'secret') && (
              <div className="border-b border-[var(--border-hairline)] px-5 py-3.5 text-xs leading-relaxed">
                <div className="font-semibold text-[var(--ink-primary)]">ConfigMap vs. Secret 한눈에 비교</div>
                <div className="mt-2 overflow-hidden rounded border border-[var(--border-hairline)]">
                  <table className="w-full text-left">
                    <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-well)] font-mono-tech text-[11px] text-[var(--ink-muted)]">
                      <tr>
                        <th className="px-2.5 py-1.5">구분</th>
                        <th className="px-2.5 py-1.5">ConfigMap</th>
                        <th className="px-2.5 py-1.5">Secret</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)] text-[var(--ink-secondary)]">
                      <tr>
                        <td className="px-2.5 py-1.5 font-medium text-[var(--ink-primary)]">저장 내용</td>
                        <td className="px-2.5 py-1.5">포트·로그 레벨·설정 파일</td>
                        <td className="px-2.5 py-1.5">DB 비밀번호·API 키·TLS</td>
                      </tr>
                      <tr>
                        <td className="px-2.5 py-1.5 font-medium text-[var(--ink-primary)]">주입 방식</td>
                        <td className="px-2.5 py-1.5">envFrom / ConfigMap 볼륨</td>
                        <td className="px-2.5 py-1.5">secretRef / Secret 볼륨</td>
                      </tr>
                      <tr>
                        <td className="px-2.5 py-1.5 font-medium text-[var(--ink-primary)]">보안 주의</td>
                        <td className="px-2.5 py-1.5">일반 텍스트 (민감 정보 금지)</td>
                        <td className="px-2.5 py-1.5 text-[var(--ink-amber-soft)]">Base64 ≠ 암호화 · Git 평문 커밋 금지</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Interactive Nesting / Layering Visualizer */}
            <div className="border-b border-[var(--border-hairline)] px-5 py-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-mono-tech flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  <Layers className="h-3.5 w-3.5 text-[var(--ink-blue)]" />
                  계층 감싸기 구조 (클릭 시 우측 YAML 연동)
                </span>
              </div>
              <div className="space-y-2">
                {item.nestingLayers.map((ring, idx) => {
                  const isActive = activeAnn?.id === ring.annotationId
                  return (
                    <button
                      key={ring.label}
                      type="button"
                      onClick={() => setSelectedAnnId(ring.annotationId)}
                      style={{
                        marginLeft: `${idx * 14}px`,
                        width: `calc(100% - ${idx * 14}px)`,
                        borderColor: isActive ? ring.accent : 'var(--border-hairline)',
                      }}
                      className={`flex items-center justify-between gap-2 rounded-md border px-3.5 py-2.5 text-left transition cursor-pointer ${
                        isActive
                          ? 'bg-[var(--bg-elevated)]'
                          : 'bg-[var(--bg-well)] hover:bg-[var(--bg-elevated)]/65'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: ring.accent }}
                          />
                          <span className="font-mono-tech truncate text-[13px] font-semibold text-[var(--ink-primary)]">
                            {ring.label}
                          </span>
                        </div>
                        <p className="mt-0.5 pl-4 text-xs leading-relaxed text-[var(--ink-secondary)]">
                          {ring.sublabel}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0"
                        style={{ color: isActive ? ring.accent : 'var(--ink-muted)' }}
                      />
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Field-to-Resource Wiring Chips */}
            <div className="border-b border-[var(--border-hairline)] px-5 py-4">
              <div className="font-mono-tech mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                <GitMerge className="h-3.5 w-3.5 text-[var(--ink-green)]" />
                다른 리소스와의 핵심 연결 고리
              </div>
              <div className="space-y-2">
                {item.wiring.map((wire) => (
                  <div
                    key={wire.fromField}
                    className="well-surface rounded-md border border-[var(--border-hairline)] px-3.5 py-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <code
                        className="font-mono-tech font-medium"
                        style={{ color: `color-mix(in oklch, ${wire.accent} var(--ink-mix), var(--ink-primary))` }}
                      >
                        {wire.fromField}
                      </code>
                      <span className="text-[var(--ink-muted)]">→</span>
                      <span className="font-medium text-[var(--ink-primary)]">
                        {wire.toTarget}
                      </span>
                    </div>
                    <div className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {wire.mechanism}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Design Rationale (Why it exists / Without it / Key takeaway) */}
            <div className="divide-y divide-[var(--border-hairline)] text-[13px]">
              <div className="px-5 py-3.5">
                <div className="font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-green)]">
                  왜 이 리소스가 따로 존재할까?
                </div>
                <p className="mt-1.5 leading-relaxed text-[var(--ink-secondary)]">
                  {item.whyItExists}
                </p>
              </div>
              <div className="px-5 py-3.5">
                <div className="font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-amber)]">
                  만약 이게 없다면?
                </div>
                <p className="mt-1.5 leading-relaxed text-[var(--ink-secondary)]">
                  {item.withoutIt}
                </p>
              </div>
              <div className="px-5 py-3.5">
                <div className="font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-blue)]">
                  실무 설계 핵심 포인트
                </div>
                <p className="mt-1.5 leading-relaxed text-[var(--ink-primary)]">
                  {item.keyTakeaway}
                </p>
              </div>
            </div>

            {/* CTA to Live Simulation & Guided Scenario */}
            <div className="mt-auto flex flex-col gap-2.5 border-t border-[var(--border-hairline)] p-4 sm:flex-row">
              {item.id !== 'replicaset' && item.id !== 'endpointslice' && (
                <button
                  type="button"
                  onClick={() => {
                    addRawManifest(item.yaml, item.kind)
                    setActiveView('simulation')
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#6ca88e]/40 bg-[#6ca88e]/12 px-3.5 py-2 text-[12.5px] font-medium text-[var(--ink-green-soft)] transition hover:bg-[#6ca88e]/22 cursor-pointer"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>시뮬레이션에 추가</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openScenarioInTopology(item.relatedScenarioId)}
                className="flex flex-1 items-center justify-between gap-2 rounded-md border border-[#7ca4cc]/40 bg-[#7ca4cc]/12 px-3.5 py-2 text-[12.5px] font-medium text-[var(--ink-blue-soft)] transition hover:bg-[#7ca4cc]/22 cursor-pointer"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Box className="h-4 w-4 shrink-0" />
                  <span className="truncate">{relatedScenario?.title ?? '관련 시나리오'}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>

          {/* Right Column: Interactive Annotated YAML & Field Anatomy */}
          <div className="flex flex-col rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)] lg:col-span-7">
            {/* YAML Header + Section Quick-Jump Chips */}
            <div className="border-b border-[var(--border-hairline)] px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-[var(--ink-blue)]" />
                  <span className="font-display text-[15px] font-semibold text-[var(--ink-primary)]">
                    설정 파일(YAML) 라인별 해부
                  </span>
                  <span className="font-mono-tech text-xs text-[var(--ink-muted)]">
                    ({yamlLines.length} lines)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyYaml}
                  className="flex items-center gap-1.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3 py-1 text-xs text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--ink-green)]" />
                      <span className="text-[var(--ink-green-soft)]">복사됨</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>YAML 복사</span>
                    </>
                  )}
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {item.annotations.map((ann) => {
                  const active = ann.id === activeAnn?.id
                  return (
                    <button
                      key={ann.id}
                      type="button"
                      onClick={() => setSelectedAnnId(ann.id)}
                      className={`font-mono-tech rounded border px-2.5 py-1 text-[11.5px] transition cursor-pointer ${
                        active
                          ? 'border-[#7ca4cc]/55 bg-[#7ca4cc]/14 text-[var(--ink-blue-soft)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      L{ann.startLine}–{ann.endLine} · {ann.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Interactive Clickable YAML Code Well */}
            <div className="well-surface hud-scroll overflow-x-auto border-b border-[var(--border-hairline)] py-3 font-mono-tech text-[13px] leading-[1.7]">
              {yamlLines.map((line, index) => {
                const lineNum = index + 1
                const matchingAnn = item.annotations.find(
                  (a) => lineNum >= a.startLine && lineNum <= a.endLine,
                )
                const isHighlighted =
                  activeAnn && lineNum >= activeAnn.startLine && lineNum <= activeAnn.endLine

                return (
                  <div
                    key={lineNum}
                    onClick={() => {
                      if (matchingAnn) setSelectedAnnId(matchingAnn.id)
                    }}
                    className={`relative flex min-w-max px-5 transition-colors ${
                      matchingAnn ? 'cursor-pointer' : ''
                    } ${
                      isHighlighted
                        ? 'bg-[#7ca4cc]/10'
                        : matchingAnn
                          ? 'hover:bg-[var(--bg-elevated)]/45'
                          : ''
                    }`}
                  >
                    {isHighlighted && (
                      <span className="absolute inset-y-0 left-0 w-0.5 bg-[#7ca4cc]" />
                    )}
                    <span
                      className={`mr-4 w-7 shrink-0 select-none text-right text-xs ${
                        isHighlighted ? 'text-[var(--ink-blue)]' : 'text-[var(--ink-line)]'
                      }`}
                    >
                      {lineNum}
                    </span>
                    <span className="whitespace-pre">{highlightYamlLine(line, help.fields[index], help)}</span>
                  </div>
                )
              })}
            </div>

            {help.tooltip}

            {/* Synchronized Field Anatomy Panel */}
            {activeAnn && (
              <div className="space-y-3.5 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="font-mono-tech rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-0.5 text-[13px] font-semibold text-[var(--ink-blue-soft)]">
                      {activeAnn.fieldPath}
                    </code>
                    <span
                      className={`rounded border px-2 py-0.5 text-[11.5px] font-medium ${
                        CATEGORY_STYLE[activeAnn.category]
                      }`}
                    >
                      {activeAnn.category}
                    </span>
                    <span className="font-mono-tech rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)]">
                      {activeAnn.required ? '필수 항목' : '선택/권장'}
                    </span>
                  </div>
                  <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                    LINES {activeAnn.startLine}–{activeAnn.endLine}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="well-surface rounded-md border border-[var(--border-hairline)] p-3.5">
                    <div className="font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      무엇을 설정하나요?
                    </div>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-primary)]">
                      {activeAnn.what}
                    </p>
                  </div>
                  <div className="well-surface rounded-md border border-[var(--border-hairline)] p-3.5">
                    <div className="font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-green)]">
                      왜 이렇게 구성하나요?
                    </div>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-secondary)]">
                      {activeAnn.why}
                    </p>
                  </div>
                </div>

                {activeAnn.pitfall && (
                  <div className="flex items-start gap-2 rounded-md border border-[#c89f5d]/35 bg-[#c89f5d]/8 px-3.5 py-2.5 text-[13px] text-[var(--ink-amber-soft)]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="leading-relaxed">
                      <span className="font-semibold">실무 주의점: </span>
                      <span className="text-[var(--ink-secondary)]">{activeAnn.pitfall}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <div id="network-flow" tabIndex={-1} className="scroll-mt-5"><NetworkFlowGuide /></div>

        <div id="ecosystem-guide" tabIndex={-1} className="scroll-mt-5"><EcosystemGuide /></div>

        <section aria-labelledby="infra-checks" className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)]">
          <h2 id="infra-checks" className="font-display px-5 py-3.5 text-base font-semibold">클러스터에서 장애 원인 확인하기</h2>
          <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
            {INFRASTRUCTURE_CHECKS.map(({ title, detail, command, source, prerequisite }) => (
              <details key={title} className="px-5 py-3 text-[13px]">
                <summary className="cursor-pointer font-medium text-[var(--ink-primary)]">{title}</summary>
                <p className="mt-2 max-w-[72ch] leading-relaxed text-[var(--ink-secondary)]">{detail}</p>
                <p className="mt-2 text-xs text-[var(--ink-secondary)]">{prerequisite}</p>
                <TerminalCommand label={title} command={command} />
                <a href={source} className="mt-2 inline-block text-xs text-[var(--ink-blue)] underline underline-offset-4">공식 문서</a>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="guide-sources" className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)] px-5 py-4 sm:px-6">
          <h2 id="guide-sources" className="font-display text-base font-semibold">공식 문서</h2>
          <p className="mt-1 max-w-[72ch] text-[13px] leading-relaxed text-[var(--ink-secondary)]">
            그림과 시나리오의 앱 이미지, 요청 수치 및 이벤트는 동작을 설명하는 예시입니다. 실제 클러스터에서 실행할 매니페스트와 절차는 로컬 실습 가이드에서 확인할 수 있습니다.
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-blue)] underline underline-offset-4">
            <li><a href="https://kubernetes.io/docs/">Kubernetes 문서</a></li>
            <li><a href="https://kubernetes.io/docs/concepts/services-networking/ingress/">Ingress와 Gateway API</a></li>
            <li><a href="https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/">EndpointSlice</a></li>
            <li><a href="https://argo-cd.readthedocs.io/en/stable/user-guide/auto_sync/">Argo CD 자동 동기화</a></li>
            <li><a href="https://opengitops.dev/#principles">OpenGitOps 원칙</a></li>
          </ul>
        </section>

        <section className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)]">
          <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
            <h3 className="font-display text-[15px] font-semibold text-[var(--ink-primary)]">
              리소스 역할과 연결 키
            </h3>
          </div>
          <div className="hud-scroll overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-well)] font-mono-tech text-[11.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-5 py-3">리소스</th>
                  <th className="px-5 py-3">apiVersion</th>
                  <th className="px-5 py-3">핵심 존재 이유</th>
                  <th className="px-5 py-3">대표 연결 키</th>
                  <th className="px-5 py-3 text-right">3D 시뮬레이션</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {MANIFEST_GUIDE_ITEMS.map((entry) => {
                  const selected = entry.id === item.id
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => handleSelectResource(entry.id)}
                      className={`transition cursor-pointer ${
                        selected
                          ? 'bg-[var(--bg-elevated)]/80'
                          : 'hover:bg-[var(--bg-elevated)]/40'
                      }`}
                    >
                      <td className="px-5 py-3 font-medium text-[var(--ink-primary)]">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: entry.accent }}
                          />
                          <span className="font-display font-semibold">{entry.kind}</span>
                        </div>
                      </td>
                      <td className="font-mono-tech px-5 py-3 text-xs text-[var(--ink-secondary)]">
                        {entry.apiVersion}
                      </td>
                      <td className="px-5 py-3 text-[var(--ink-secondary)]">
                        {entry.koreanTitle}
                      </td>
                      <td className="font-mono-tech px-5 py-3 text-xs text-[var(--ink-blue)]">
                        {entry.wiring[0]?.fromField ?? '-'}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            openScenarioInTopology(entry.relatedScenarioId)
                          }}
                          className="font-mono-tech inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] transition hover:border-[#7ca4cc]/50 hover:text-[var(--ink-blue-soft)] cursor-pointer"
                        >
                          <span>실습</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
