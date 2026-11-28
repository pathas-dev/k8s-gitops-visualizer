import type { ResourceKind } from '../types/topology'

interface ArchitectureNodeSpec {
  id: ResourceKind
  title: string
  apiVersion: string
  role: string
  x: number
  y: number
  w: number
  h: number
  accent: string
}

interface ArchitectureEdgeSpec {
  id: string
  from: ResourceKind | 'external'
  to: ResourceKind
  path: string
  label: string
  labelX: number
  labelY: number
  color: string
  dashed?: boolean
}

const ARCH_NODES: ArchitectureNodeSpec[] = [
  {
    id: 'argocd',
    title: 'Argo CD Application',
    apiVersion: 'argoproj.io/v1alpha1',
    role: 'Git → 클러스터 자동 동기화',
    x: 36,
    y: 46,
    w: 214,
    h: 60,
    accent: '#7ca4cc',
  },
  {
    id: 'hpa',
    title: 'HPA',
    apiVersion: 'autoscaling/v2',
    role: 'CPU 기준 replicas 조절',
    x: 524,
    y: 46,
    w: 180,
    h: 60,
    accent: '#c89f5d',
  },
  {
    id: 'configmap',
    title: 'ConfigMap',
    apiVersion: 'v1',
    role: '환경변수 · 설정 분리',
    x: 770,
    y: 46,
    w: 188,
    h: 60,
    accent: '#b3a188',
  },
  {
    id: 'ingress',
    title: 'Ingress',
    apiVersion: 'networking.k8s.io/v1',
    role: '도메인 · URL 라우팅',
    x: 150,
    y: 218,
    w: 150,
    h: 60,
    accent: '#6ca88e',
  },
  {
    id: 'service',
    title: 'Service',
    apiVersion: 'v1',
    role: '고정 VIP · 로드밸런서',
    x: 338,
    y: 218,
    w: 148,
    h: 60,
    accent: '#6ca88e',
  },
  {
    id: 'deployment',
    title: 'Deployment',
    apiVersion: 'apps/v1',
    role: '롤링 배포 · 롤백 총괄',
    x: 528,
    y: 218,
    w: 178,
    h: 60,
    accent: '#b3a188',
  },
  {
    id: 'replicaset',
    title: 'ReplicaSet',
    apiVersion: 'apps/v1',
    role: 'Pod 수 유지 · 자가치유',
    x: 756,
    y: 218,
    w: 178,
    h: 60,
    accent: '#b3a188',
  },
  {
    id: 'pod',
    title: 'Pod',
    apiVersion: 'v1',
    role: '컨테이너 실행 최소 단위',
    x: 984,
    y: 218,
    w: 166,
    h: 60,
    accent: '#6ca88e',
  },
  { id: 'secret', title: 'Secret', apiVersion: 'v1', role: '자격 증명 · 키 주입', x: 298, y: 402, w: 188, h: 60, accent: '#a996c1' },
  { id: 'statefulset', title: 'StatefulSet', apiVersion: 'apps/v1', role: 'Pod 순번 · 고정 식별자', x: 599, y: 402, w: 188, h: 60, accent: '#b3a188' },
  { id: 'pvc', title: 'PersistentVolumeClaim', apiVersion: 'v1', role: '영속 스토리지 요청', x: 914, y: 402, w: 236, h: 60, accent: '#a996c1' },
  { id: 'endpointslice', title: 'EndpointSlice', apiVersion: 'discovery.k8s.io/v1', role: '백엔드 주소 · 준비 상태', x: 590, y: 306, w: 186, h: 60, accent: '#6ca88e' },
]

const ARCH_EDGES: ArchitectureEdgeSpec[] = [
  {
    id: 'argo-ing',
    from: 'argocd',
    to: 'ingress',
    path: 'M 143 106 C 143 150, 224 148, 224 218',
    label: 'sync',
    labelX: 180,
    labelY: 152,
    color: '#7ca4cc',
    dashed: true,
  },
  {
    id: 'argo-dep',
    from: 'argocd',
    to: 'deployment',
    path: 'M 250 82 C 370 82, 412 162, 528 232',
    label: 'reconciles',
    labelX: 386,
    labelY: 152,
    color: '#7ca4cc',
    dashed: true,
  },
  {
    id: 'hpa-dep',
    from: 'hpa',
    to: 'deployment',
    path: 'M 614 106 L 614 218',
    label: 'scaleTargetRef',
    labelX: 614,
    labelY: 152,
    color: '#c89f5d',
  },
  {
    id: 'cfg-dep',
    from: 'configmap',
    to: 'deployment',
    path: 'M 864 106 C 864 150, 676 146, 676 218',
    label: 'envFrom',
    labelX: 776,
    labelY: 152,
    color: '#b3a188',
  },
  {
    id: 'ext-ing',
    from: 'external',
    to: 'ingress',
    path: 'M 114 248 L 150 248',
    label: '',
    labelX: 132,
    labelY: 236,
    color: '#6ca88e',
  },
  {
    id: 'ing-svc',
    from: 'ingress',
    to: 'service',
    path: 'M 300 248 L 338 248',
    label: ':80',
    labelX: 319,
    labelY: 236,
    color: '#6ca88e',
  },
  {
    id: 'svc-slice',
    from: 'service',
    to: 'endpointslice',
    path: 'M 412 278 C 412 328, 512 336, 590 336',
    label: 'selector',
    labelX: 493,
    labelY: 315,
    color: '#6ca88e',
    dashed: true,
  },
  { id: 'slice-pod', from: 'endpointslice', to: 'pod', path: 'M 776 336 C 927 336, 1067 334, 1067 278', label: 'targetRef · Ready', labelX: 887, labelY: 320, color: '#6ca88e', dashed: true },
  {
    id: 'dep-rs',
    from: 'deployment',
    to: 'replicaset',
    path: 'M 706 248 L 756 248',
    label: 'owns',
    labelX: 731,
    labelY: 236,
    color: '#b3a188',
  },
  {
    id: 'rs-pod',
    from: 'replicaset',
    to: 'pod',
    path: 'M 934 248 L 984 248',
    label: 'owns',
    labelX: 959,
    labelY: 236,
    color: '#b3a188',
  },
  { id: 'db-secret', from: 'statefulset', to: 'secret', path: 'M 599 432 L 486 432', label: 'secretRef', labelX: 543, labelY: 420, color: '#a996c1', dashed: true },
  { id: 'db-pvc', from: 'statefulset', to: 'pvc', path: 'M 787 432 L 914 432', label: 'claimName', labelX: 850, labelY: 420, color: '#a996c1', dashed: true },
  { id: 'db-pod', from: 'statefulset', to: 'pod', path: 'M 693 402 C 693 353, 1117 384, 1117 278', label: 'owns', labelX: 963, labelY: 351, color: '#b3a188' },
]

interface ManifestArchitectureMapProps {
  selectedId: ResourceKind
  onSelect: (id: ResourceKind) => void
}

export function ManifestArchitectureMap({
  selectedId,
  onSelect,
}: ManifestArchitectureMapProps) {
  return (
    <div className="hud-scroll overflow-x-auto">
      <svg
        viewBox="0 0 1180 485"
        className="h-auto w-full min-w-[820px] select-none"
        role="img"
        aria-label="Kubernetes 핵심 리소스 연결 구조도"
      >
        <defs>
          {['#7ca4cc', '#6ca88e', '#b3a188', '#c89f5d', '#a996c1'].map((col) => (
            <marker
              key={col}
              id={`arrow-${col.slice(1)}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={col} />
            </marker>
          ))}
        </defs>

        {/* Architectural Band 1: Control, Autoscale & Config */}
        <rect
          x="14"
          y="10"
          width="1152"
          height="108"
          rx="10"
          fill="rgba(124, 164, 204, 0.03)"
          stroke="var(--border-hairline)"
          strokeWidth="1"
        />
        <text
          x="28"
          y="32"
          fill="var(--ink-muted)"
          fontSize="11"
          fontFamily="var(--font-mono)"
          fontWeight="600"
          letterSpacing="1.4"
        >
          GITOPS · AUTOSCALE · CONFIG PLANE
        </text>

        {/* Architectural Band 2: Traffic Routing */}
        <rect
          x="14"
          y="184"
          width="486"
          height="108"
          rx="10"
          fill="rgba(108, 168, 142, 0.03)"
          stroke="rgba(108, 168, 142, 0.22)"
          strokeWidth="1"
        />
        <text
          x="28"
          y="206"
          fill="var(--ink-green-soft)"
          fontSize="11"
          fontFamily="var(--font-mono)"
          fontWeight="600"
          letterSpacing="1.4"
        >
          TRAFFIC ROUTING
        </text>

        {/* Architectural Band 3: Workload Ownership Chain */}
        <rect
          x="514"
          y="184"
          width="652"
          height="108"
          rx="10"
          fill="rgba(179, 161, 136, 0.03)"
          stroke="rgba(179, 161, 136, 0.22)"
          strokeWidth="1"
        />
        <text
          x="1152"
          y="206"
          textAnchor="end"
          fill="var(--ink-sand-soft)"
          fontSize="11"
          fontFamily="var(--font-mono)"
          fontWeight="600"
          letterSpacing="1.4"
        >
          WORKLOAD OWNERSHIP CHAIN
        </text>

        <rect x="14" y="377" width="1152" height="98" rx="10" fill="rgba(169, 150, 193, 0.04)" stroke="var(--border-hairline)" />
        <text x="28" y="401" fill="var(--ink-secondary)" fontSize="11" fontFamily="var(--font-mono)" fontWeight="600" letterSpacing="1.4">
          STATEFUL WORKLOAD · STORAGE
        </text>

        {/* External HTTP Client Pill */}
        <rect
          x="26"
          y="231"
          width="88"
          height="34"
          rx="17"
          fill="var(--bg-label)"
          stroke="rgba(108, 168, 142, 0.38)"
          strokeWidth="1"
        />
        <text
          x="70"
          y="252"
          textAnchor="middle"
          fill="var(--ink-secondary)"
          fontSize="11.5"
          fontFamily="var(--font-mono)"
          fontWeight="500"
        >
          HTTP :80
        </text>

        {/* Edges */}
        {ARCH_EDGES.map((edge) => {
          const isTouching = edge.from === selectedId || edge.to === selectedId
          const opacity = isTouching ? 1 : 0.56
          const strokeWidth = isTouching ? 1.85 : 1.2
          return (
            <g key={edge.id} style={{ opacity, transition: 'opacity 160ms ease' }}>
              <path
                d={edge.path}
                fill="none"
                stroke={edge.color}
                strokeWidth={strokeWidth}
                strokeDasharray={edge.dashed ? '4 3' : undefined}
                markerEnd={`url(#arrow-${edge.color.slice(1)})`}
              />
              {edge.label && (
                <text
                  x={edge.labelX}
                  y={edge.labelY}
                  textAnchor="middle"
                  fill={isTouching ? `color-mix(in oklch, ${edge.color} var(--ink-mix), var(--ink-primary))` : 'var(--ink-secondary)'}
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                  fontWeight={isTouching ? '600' : '500'}
                  stroke="var(--bg-void)"
                  strokeWidth="5"
                  strokeLinejoin="round"
                  style={{ paintOrder: 'stroke' }}
                >
                  {edge.label}
                </text>
              )}
            </g>
          )
        })}

        {/* Clickable Resource Nodes */}
        {ARCH_NODES.map((node) => {
          const selected = node.id === selectedId
          return (
            <g
              key={node.id}
              onClick={() => onSelect(node.id)}
              style={{ cursor: 'pointer' }}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onSelect(node.id)
                }
              }}
            >
              <rect
                x={node.x}
                y={node.y}
                width={node.w}
                height={node.h}
                rx="8"
                fill={selected ? 'var(--bg-label-active)' : 'var(--bg-label)'}
                stroke={selected ? node.accent : 'var(--border-hairline)'}
                strokeWidth={selected ? 1.6 : 1}
              />
              {/* Left color indicator bar */}
              <rect
                x={node.x}
                y={node.y + 8}
                width="3"
                height={node.h - 16}
                rx="1.5"
                fill={node.accent}
                opacity={selected ? 0.95 : 0.55}
              />
              <text
                x={node.x + 13}
                y={node.y + 18}
                fill={node.accent}
                fontSize="10.5"
                fontFamily="var(--font-mono)"
                fontWeight="600"
              >
                {node.apiVersion}
              </text>
              <text
                x={node.x + 13}
                y={node.y + 37}
                fill="var(--ink-primary)"
                fontSize="14"
                fontFamily="var(--font-display)"
                fontWeight="600"
              >
                {node.title}
              </text>
              <text
                x={node.x + 13}
                y={node.y + 52}
                fill="var(--ink-secondary)"
                fontSize="11.5"
                fontFamily="var(--font-sans)"
              >
                {node.role}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
