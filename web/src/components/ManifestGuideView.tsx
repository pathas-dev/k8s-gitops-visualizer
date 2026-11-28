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
  MANIFEST_GUIDE_ITEMS,
  UNIVERSAL_SECTIONS,
  type FieldCategory,
} from '../data/manifestGuide'
import { useClusterStore } from '../store/useClusterStore'
import { useSimulationStore } from '../store/useSimulationStore'
import type { ResourceKind } from '../types/topology'
import { ManifestArchitectureMap } from './ManifestArchitectureMap'
import { highlightYamlLine } from './YamlCode'

const CATEGORY_STYLE: Record<FieldCategory, string> = {
  식별: 'border-[#49b3f2]/35 bg-[#49b3f2]/12 text-[#7cc4f5]',
  '연결 고리': 'border-[#2ec28b]/35 bg-[#2ec28b]/12 text-[#2ec28b]',
  '배포 전략': 'border-[#c5a880]/40 bg-[#c5a880]/12 text-[#dec7a4]',
  안정성: 'border-[#2ec28b]/35 bg-[#2ec28b]/12 text-[#5cd6a9]',
  스케일링: 'border-[#e8a838]/40 bg-[#e8a838]/12 text-[#f0be67]',
  '설정 주입': 'border-[#c5a880]/40 bg-[#c5a880]/12 text-[#dec7a4]',
  'GitOps 정책': 'border-[#49b3f2]/35 bg-[#49b3f2]/12 text-[#7cc4f5]',
}

export function ManifestGuideView() {
  const { guideResourceId, setGuideResourceId, openScenarioInTopology, setActiveView } =
    useClusterStore()
  const addRawManifest = useSimulationStore((s) => s.addRawManifest)
  const [copied, setCopied] = useState(false)

  const item =
    MANIFEST_GUIDE_ITEMS.find((m) => m.id === guideResourceId) ?? MANIFEST_GUIDE_ITEMS[2]

  const [selectedAnnId, setSelectedAnnId] = useState<string>(
    () => item.annotations[0]?.id ?? '',
  )

  useEffect(() => {
    setSelectedAnnId(item.annotations[0]?.id ?? '')
  }, [item.id, item.annotations])

  const activeAnn =
    item.annotations.find((a) => a.id === selectedAnnId) ?? item.annotations[0]

  const yamlLines = item.yaml.split('\n')

  const handleSelectResource = (id: ResourceKind) => {
    setGuideResourceId(id)
  }

  const handleCopyYaml = async () => {
    await navigator.clipboard.writeText(item.yaml)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }

  return (
    <div className="hud-scroll fixed inset-0 top-13 overflow-y-auto bg-[var(--bg-void)]">
      <div className="mx-auto max-w-[1380px] space-y-5 px-4 py-5 sm:px-6">
        {/* Section 1: Big-Picture Architecture + Universal 4+1 Manifest Structure */}
        <section className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
            <div>
              <h2 className="font-display text-base font-semibold tracking-tight text-[var(--ink-primary)]">
                Kubernetes 리소스 전체 그림 & 설정 파일(YAML) 해부
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                아래 아키텍처 맵에서 리소스를 클릭하면, 왜 존재하고 어떤 설정 항목들이 서로 연결되는지 바로 해부해 줍니다.
              </p>
            </div>
            <div className="font-mono-tech flex flex-wrap items-center gap-3 text-[10.5px] text-[var(--ink-muted)]">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#2ec28b]" />
                트래픽 · 실행 (Ingress / Service / Pod)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#c5a880]" />
                소유 · 설정 (Deployment / RS / Config)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#49b3f2]" />
                GitOps (Argo CD)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#e8a838]" />
                오토스케일 (HPA)
              </span>
            </div>
          </div>

          <div className="px-3 py-3 sm:px-4">
            <ManifestArchitectureMap
              selectedId={item.id}
              onSelect={handleSelectResource}
            />
          </div>

          {/* Quick-select pills (useful on touch/narrow viewports or rapid switching) */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-hairline)] px-4 py-2.5">
            <span className="font-mono-tech mr-1 text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
              리소스 선택:
            </span>
            {MANIFEST_GUIDE_ITEMS.map((entry) => {
              const active = entry.id === item.id
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => handleSelectResource(entry.id)}
                  className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-well)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: entry.accent }}
                  />
                  <span>{entry.kind}</span>
                </button>
              )
            })}
          </div>

          {/* Universal K8s YAML 4+1 Anatomy Strip */}
          <div className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] md:grid-cols-5 md:divide-x md:divide-y-0">
            {UNIVERSAL_SECTIONS.map((sec) => (
              <div key={sec.key} className="px-3.5 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: sec.accent }}
                  />
                  <code
                    className="font-mono-tech text-[11px] font-semibold"
                    style={{ color: sec.accent }}
                  >
                    {sec.key}
                  </code>
                </div>
                <div className="mt-0.5 text-[11.5px] font-medium text-[var(--ink-primary)]">
                  {sec.role}
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                  {sec.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Section 2: Split Interactive Blueprint (Left) + Annotated YAML Explorer (Right) */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: Structural Wrapping & Design Rationale */}
          <div className="flex flex-col rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)] lg:col-span-5">
            {/* Resource Header */}
            <div className="border-b border-[var(--border-hairline)] px-4 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="font-mono-tech rounded border px-2 py-0.5 text-[10.5px] font-semibold"
                  style={{
                    color: item.accent,
                    borderColor: `${item.accent}55`,
                    backgroundColor: `${item.accent}18`,
                  }}
                >
                  {item.apiVersion}
                </span>
                <span className="font-mono-tech text-[10.5px] text-[var(--ink-muted)]">
                  {item.controlledBy.length > 0 ? `상위: ${item.controlledBy.join(', ')}` : 'Root Spec'}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2.5">
                <h3 className="font-display text-xl font-bold tracking-tight text-[var(--ink-primary)]">
                  {item.kind}
                </h3>
                <span className="text-xs font-medium text-[var(--ink-secondary)]">
                  {item.koreanTitle}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {item.tagline}
              </p>
            </div>

            {/* Interactive Nesting / Layering Visualizer */}
            <div className="border-b border-[var(--border-hairline)] px-4 py-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="font-mono-tech flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  <Layers className="h-3.5 w-3.5 text-[#49b3f2]" />
                  계층 감싸기 구조 (클릭 시 우측 YAML 연동)
                </span>
              </div>
              <div className="space-y-1.5">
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
                      className={`flex items-center justify-between gap-2 rounded border px-3 py-2 text-left transition cursor-pointer ${
                        isActive
                          ? 'bg-[var(--bg-elevated)]'
                          : 'bg-[var(--bg-well)] hover:bg-[var(--bg-elevated)]/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: ring.accent }}
                          />
                          <span className="font-mono-tech truncate text-xs font-semibold text-[var(--ink-primary)]">
                            {ring.label}
                          </span>
                        </div>
                        <p className="mt-0.5 pl-4 text-[11px] text-[var(--ink-muted)]">
                          {ring.sublabel}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: isActive ? ring.accent : 'var(--ink-muted)' }}
                      />
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Field-to-Resource Wiring Chips */}
            <div className="border-b border-[var(--border-hairline)] px-4 py-3.5">
              <div className="font-mono-tech mb-2.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                <GitMerge className="h-3.5 w-3.5 text-[#2ec28b]" />
                다른 리소스와의 핵심 연결 고리
              </div>
              <div className="space-y-2">
                {item.wiring.map((wire) => (
                  <div
                    key={wire.fromField}
                    className="well-surface rounded border border-[var(--border-hairline)] px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <code
                        className="font-mono-tech font-medium"
                        style={{ color: wire.accent }}
                      >
                        {wire.fromField}
                      </code>
                      <span className="text-[var(--ink-muted)]">→</span>
                      <span className="font-medium text-[var(--ink-primary)]">
                        {wire.toTarget}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                      {wire.mechanism}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Design Rationale (Why it exists / Without it / Key takeaway) */}
            <div className="divide-y divide-[var(--border-hairline)] text-xs">
              <div className="px-4 py-3">
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#2ec28b]">
                  왜 이 리소스가 따로 존재할까?
                </div>
                <p className="mt-1 leading-relaxed text-[var(--ink-secondary)]">
                  {item.whyItExists}
                </p>
              </div>
              <div className="px-4 py-3">
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#e8a838]">
                  만약 이게 없다면?
                </div>
                <p className="mt-1 leading-relaxed text-[var(--ink-secondary)]">
                  {item.withoutIt}
                </p>
              </div>
              <div className="px-4 py-3">
                <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#49b3f2]">
                  실무 설계 핵심 포인트
                </div>
                <p className="mt-1 leading-relaxed text-[var(--ink-primary)]">
                  {item.keyTakeaway}
                </p>
              </div>
            </div>

            {/* CTA to Live Simulation & Guided Scenario */}
            <div className="mt-auto flex flex-col gap-2 border-t border-[var(--border-hairline)] p-3.5 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  addRawManifest(item.yaml, item.kind)
                  setActiveView('simulation')
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#2ec28b]/45 bg-[#2ec28b]/12 px-3 py-2 text-xs font-medium text-[#5be0af] transition hover:bg-[#2ec28b]/22 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>시뮬레이션에 추가</span>
              </button>
              <button
                type="button"
                onClick={() => openScenarioInTopology(item.relatedScenarioId)}
                className="flex flex-1 items-center justify-between gap-2 rounded-md border border-[#49b3f2]/40 bg-[#49b3f2]/12 px-3 py-2 text-xs font-medium text-[#7cc4f5] transition hover:bg-[#49b3f2]/20 cursor-pointer"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Box className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{item.relatedScenarioLabel}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          </div>

          {/* Right Column: Interactive Annotated YAML & Field Anatomy */}
          <div className="flex flex-col rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)] lg:col-span-7">
            {/* YAML Header + Section Quick-Jump Chips */}
            <div className="border-b border-[var(--border-hairline)] px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4 text-[#49b3f2]" />
                  <span className="font-display text-sm font-semibold text-[var(--ink-primary)]">
                    설정 파일(YAML) 라인별 해부
                  </span>
                  <span className="font-mono-tech text-[10.5px] text-[var(--ink-muted)]">
                    ({yamlLines.length} lines)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyYaml}
                  className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-1 text-[11px] text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-[#2ec28b]" />
                      <span className="text-[#2ec28b]">복사됨</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>YAML 복사</span>
                    </>
                  )}
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {item.annotations.map((ann) => {
                  const active = ann.id === activeAnn?.id
                  return (
                    <button
                      key={ann.id}
                      type="button"
                      onClick={() => setSelectedAnnId(ann.id)}
                      className={`font-mono-tech rounded border px-2 py-0.5 text-[10.5px] transition cursor-pointer ${
                        active
                          ? 'border-[#49b3f2]/55 bg-[#49b3f2]/15 text-[#7cc4f5]'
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
            <div className="well-surface hud-scroll overflow-x-auto border-b border-[var(--border-hairline)] py-2.5 font-mono-tech text-[11.5px] leading-[1.65]">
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
                    className={`relative flex min-w-max px-4 transition-colors ${
                      matchingAnn ? 'cursor-pointer' : ''
                    } ${
                      isHighlighted
                        ? 'bg-[#49b3f2]/12'
                        : matchingAnn
                          ? 'hover:bg-[var(--bg-elevated)]/45'
                          : ''
                    }`}
                  >
                    {isHighlighted && (
                      <span className="absolute inset-y-0 left-0 w-0.5 bg-[#49b3f2]" />
                    )}
                    <span
                      className={`mr-4 w-6 shrink-0 select-none text-right text-[10.5px] ${
                        isHighlighted ? 'text-[#49b3f2]' : 'text-[oklch(0.46_0.015_245)]'
                      }`}
                    >
                      {lineNum}
                    </span>
                    <span className="whitespace-pre">{highlightYamlLine(line)}</span>
                  </div>
                )
              })}
            </div>

            {/* Synchronized Field Anatomy Panel */}
            {activeAnn && (
              <div className="space-y-3 px-4 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="font-mono-tech rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-xs font-semibold text-[#49b3f2]">
                      {activeAnn.fieldPath}
                    </code>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10.5px] font-medium ${
                        CATEGORY_STYLE[activeAnn.category]
                      }`}
                    >
                      {activeAnn.category}
                    </span>
                    <span className="font-mono-tech rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[10px] text-[var(--ink-secondary)]">
                      {activeAnn.required ? '필수 항목' : '선택/권장'}
                    </span>
                  </div>
                  <span className="font-mono-tech text-[10.5px] text-[var(--ink-muted)]">
                    LINES {activeAnn.startLine}–{activeAnn.endLine}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="well-surface rounded border border-[var(--border-hairline)] p-3">
                    <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      무엇을 설정하나요?
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-primary)]">
                      {activeAnn.what}
                    </p>
                  </div>
                  <div className="well-surface rounded border border-[var(--border-hairline)] p-3">
                    <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#2ec28b]">
                      왜 이렇게 구성하나요?
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {activeAnn.why}
                    </p>
                  </div>
                </div>

                {activeAnn.pitfall && (
                  <div className="flex items-start gap-2 rounded border border-[#e8a838]/35 bg-[#e8a838]/8 px-3 py-2 text-xs text-[#f0be67]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div>
                      <span className="font-semibold">실무 주의점: </span>
                      <span className="text-[var(--ink-secondary)]">{activeAnn.pitfall}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Section 3: 8 Core Resources Summary Matrix */}
        <section className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)]">
          <div className="border-b border-[var(--border-hairline)] px-4 py-3">
            <h3 className="font-display text-sm font-semibold text-[var(--ink-primary)]">
              8대 핵심 리소스 역할 & 연결 키 한눈에 정리
            </h3>
          </div>
          <div className="hud-scroll overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-well)] font-mono-tech text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-4 py-2.5">리소스</th>
                  <th className="px-4 py-2.5">apiVersion</th>
                  <th className="px-4 py-2.5">핵심 존재 이유</th>
                  <th className="px-4 py-2.5">대표 연결 키</th>
                  <th className="px-4 py-2.5 text-right">3D 시뮬레이션</th>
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
                      <td className="px-4 py-2.5 font-medium text-[var(--ink-primary)]">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: entry.accent }}
                          />
                          <span className="font-display font-semibold">{entry.kind}</span>
                        </div>
                      </td>
                      <td className="font-mono-tech px-4 py-2.5 text-[11px] text-[var(--ink-secondary)]">
                        {entry.apiVersion}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--ink-secondary)]">
                        {entry.koreanTitle}
                      </td>
                      <td className="font-mono-tech px-4 py-2.5 text-[11px] text-[#49b3f2]">
                        {entry.wiring[0]?.fromField ?? '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            openScenarioInTopology(entry.relatedScenarioId)
                          }}
                          className="font-mono-tech inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2 py-0.5 text-[10.5px] text-[var(--ink-secondary)] transition hover:border-[#49b3f2]/45 hover:text-[#7cc4f5] cursor-pointer"
                        >
                          <span>실습</span>
                          <ArrowRight className="h-3 w-3" />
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
