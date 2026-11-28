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
    x: 34,
    y: 22,
    w: 196,
    h: 52,
    accent: '#49b3f2',
  },
  {
    id: 'hpa',
    title: 'HPA',
    apiVersion: 'autoscaling/v2',
    role: 'CPU 기준 replicas 조절',
    x: 504,
    y: 22,
    w: 164,
    h: 52,
    accent: '#e8a838',
  },
  {
    id: 'configmap',
    title: 'ConfigMap',
    apiVersion: 'v1',
    role: '환경변수 · 설정 분리',
    x: 742,
    y: 22,
    w: 170,
    h: 52,
    accent: '#c5a880',
  },
  {
    id: 'ingress',
    title: 'Ingress',
    apiVersion: 'networking.k8s.io/v1',
    role: '도메인 · URL 라우팅',
    x: 146,
    y: 138,
    w: 142,
    h: 54,
    accent: '#2ec28b',
  },
  {
    id: 'service',
    title: 'Service',
    apiVersion: 'v1',
    role: '고정 VIP · 로드밸런서',
    x: 326,
    y: 138,
    w: 140,
    h: 54,
    accent: '#2ec28b',
  },
  {
    id: 'deployment',
    title: 'Deployment',
    apiVersion: 'apps/v1',
    role: '롤링 배포 · 롤백 총괄',
    x: 504,
    y: 138,
    w: 164,
    h: 54,
    accent: '#c5a880',
  },
  {
    id: 'replicaset',
    title: 'ReplicaSet',
    apiVersion: 'apps/v1',
    role: 'Pod 수 유지 · 자가치유',
    x: 722,
    y: 138,
    w: 164,
    h: 54,
    accent: '#c5a880',
  },
  {
    id: 'pod',
    title: 'Pod',
    apiVersion: 'v1',
    role: '컨테이너 실행 최소 단위',
    x: 940,
    y: 138,
    w: 152,
    h: 54,
    accent: '#2ec28b',
  },
]

const ARCH_EDGES: ArchitectureEdgeSpec[] = [
  {
    id: 'argo-ing',
    from: 'argocd',
    to: 'ingress',
    path: 'M 132 74 C 132 106, 217 104, 217 138',
    label: 'sync',
    labelX: 174,
    labelY: 102,
    color: '#49b3f2',
    dashed: true,
  },
  {
    id: 'argo-dep',
    from: 'argocd',
    to: 'deployment',
    path: 'M 230 56 C 340 56, 390 112, 504 152',
    label: 'reconciles',
    labelX: 356,
    labelY: 106,
    color: '#49b3f2',
    dashed: true,
  },
  {
    id: 'hpa-dep',
    from: 'hpa',
    to: 'deployment',
    path: 'M 586 74 L 586 138',
    label: 'scaleTargetRef',
    labelX: 586,
    labelY: 106,
    color: '#e8a838',
  },
  {
    id: 'cfg-dep',
    from: 'configmap',
    to: 'deployment',
    path: 'M 827 74 C 827 104, 646 100, 646 138',
    label: 'envFrom',
    labelX: 744,
    labelY: 106,
    color: '#c5a880',
  },
  {
    id: 'ext-ing',
    from: 'external',
    to: 'ingress',
    path: 'M 110 165 L 146 165',
    label: '',
    labelX: 128,
    labelY: 155,
    color: '#2ec28b',
  },
  {
    id: 'ing-svc',
    from: 'ingress',
    to: 'service',
    path: 'M 288 165 L 326 165',
    label: ':80',
    labelX: 307,
    labelY: 154,
    color: '#2ec28b',
  },
  {
    id: 'svc-pod',
    from: 'service',
    to: 'pod',
    path: 'M 396 192 C 396 226, 1016 226, 1016 192',
    label: 'label selector (app=demo-web) → Ready Pods',
    labelX: 706,
    labelY: 222,
    color: '#2ec28b',
  },
  {
    id: 'dep-rs',
    from: 'deployment',
    to: 'replicaset',
    path: 'M 668 165 L 722 165',
    label: 'owns',
    labelX: 695,
    labelY: 154,
    color: '#c5a880',
  },
  {
    id: 'rs-pod',
    from: 'replicaset',
    to: 'pod',
    path: 'M 886 165 L 940 165',
    label: 'owns',
    labelX: 913,
    labelY: 154,
    color: '#c5a880',
  },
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
        viewBox="0 0 1120 242"
        className="h-auto w-full min-w-[760px] select-none"
        role="img"
        aria-label="Kubernetes 핵심 리소스 연결 구조도"
      >
        <defs>
          {['#49b3f2', '#2ec28b', '#c5a880', '#e8a838'].map((col) => (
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

        {/* Subtle Architectural Band Frames */}
        <rect
          x="12"
          y="8"
          width="1096"
          height="78"
          rx="6"
          fill="rgba(73, 179, 242, 0.025)"
          stroke="rgba(104, 117, 136, 0.24)"
          strokeWidth="1"
        />
        <text
          x="22"
          y="20"
          fill="rgba(154, 167, 184, 0.55)"
          fontSize="9"
          fontFamily="var(--font-mono)"
          letterSpacing="1.6"
        >
          GITOPS · AUTOSCALE · CONFIG PLANE
        </text>

        <rect
          x="12"
          y="122"
          width="468"
          height="92"
          rx="6"
          fill="rgba(46, 194, 139, 0.025)"
          stroke="rgba(46, 194, 139, 0.22)"
          strokeWidth="1"
        />
        <text
          x="22"
          y="134"
          fill="rgba(46, 194, 139, 0.6)"
          fontSize="9"
          fontFamily="var(--font-mono)"
          letterSpacing="1.6"
        >
          TRAFFIC ROUTING
        </text>

        <rect
          x="490"
          y="122"
          width="618"
          height="92"
          rx="6"
          fill="rgba(197, 168, 128, 0.025)"
          stroke="rgba(197, 168, 128, 0.22)"
          strokeWidth="1"
        />
        <text
          x="1096"
          y="134"
          textAnchor="end"
          fill="rgba(197, 168, 128, 0.7)"
          fontSize="9"
          fontFamily="var(--font-mono)"
          letterSpacing="1.6"
        >
          WORKLOAD OWNERSHIP CHAIN
        </text>

        {/* External HTTP Client Pill */}
        <rect
          x="22"
          y="149"
          width="88"
          height="32"
          rx="16"
          fill="#0d131c"
          stroke="rgba(46, 194, 139, 0.4)"
          strokeWidth="1"
        />
        <text
          x="66"
          y="168.5"
          textAnchor="middle"
          fill="#9aa7b8"
          fontSize="10.5"
          fontFamily="var(--font-mono)"
        >
          HTTP :80
        </text>

        {/* Edges */}
        {ARCH_EDGES.map((edge) => {
          const isTouching = edge.from === selectedId || edge.to === selectedId
          const opacity = isTouching ? 1 : 0.48
          const strokeWidth = isTouching ? 1.85 : 1.15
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
                  fill={isTouching ? edge.color : '#a4b2c4'}
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                  stroke="#0d131c"
                  strokeWidth="4"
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
                rx="6"
                fill={selected ? '#172231' : '#0f1621'}
                stroke={selected ? node.accent : 'rgba(104, 117, 136, 0.45)'}
                strokeWidth={selected ? 1.8 : 1}
              />
              {/* Left color indicator bar */}
              <rect
                x={node.x}
                y={node.y + 6}
                width="3"
                height={node.h - 12}
                rx="1.5"
                fill={node.accent}
                opacity={selected ? 1 : 0.65}
              />
              <text
                x={node.x + 12}
                y={node.y + 16}
                fill={node.accent}
                fontSize="9"
                fontFamily="var(--font-mono)"
                fontWeight="600"
              >
                {node.apiVersion}
              </text>
              <text
                x={node.x + 12}
                y={node.y + 31}
                fill="#e6ebf2"
                fontSize="12.5"
                fontFamily="var(--font-display)"
                fontWeight="600"
              >
                {node.title}
              </text>
              <text
                x={node.x + 12}
                y={node.y + 44}
                fill="#8e9cad"
                fontSize="10"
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
