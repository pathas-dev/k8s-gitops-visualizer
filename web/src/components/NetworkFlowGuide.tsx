import { useId, useState } from 'react'
import { ArrowDown, ArrowRight, Network } from 'lucide-react'
import { LAB_PROD, LAB_REQUEST } from '../data/localLab'
import { LAB_GUIDE_URL } from '../data/localLabFiles'
import { TerminalCommand } from './TerminalCommand'

const FLOWS = [
  {
    id: 'external',
    title: '외부 → Pod',
    detail: 'Traefik이 Host와 경로를 보고 Service를 선택합니다. 이 실습의 Traefik은 기본적으로 Service의 백엔드 Pod로 직접 연결할 수 있습니다. 아래 화살표는 규칙이 참조하는 순서입니다.',
    hops: [
      { label: '호스트', value: 'prod.localhost:80' },
      { label: 'k3d 로드밸런서', value: '호스트 80 → 노드 80' },
      { label: 'Traefik', value: 'Host + Prefix /' },
      { label: 'Service', value: 'demo-web-svc:80' },
      { label: 'Ready Pod', value: 'targetPort: http → 80' },
    ],
    prerequisite: '기본 웹앱 배포 후 응답의 Hostname을 확인하세요.',
    command: LAB_REQUEST,
  },
  {
    id: 'internal',
    title: 'Pod → 내부 Service',
    detail: 'Docker Compose 내부 네트워크에서 컨테이너 서비스명으로 부르듯, 같은 네임스페이스에서는 짧은 Service 이름(demo-web-svc, backend:3000)으로 통신합니다. DNS가 ClusterIP를 돌려주면 Service 데이터 플레인이 EndpointSlice에 기록된 IP·포트·Ready 상태를 바탕으로 Pod에 연결합니다.',
    hops: [
      { label: '클라이언트 Pod', value: 'demo-prod' },
      { label: '클러스터 DNS', value: 'demo-web-svc' },
      { label: 'Service', value: 'ClusterIP:80' },
      { label: '백엔드 목록', value: 'EndpointSlice · ready' },
      { label: 'Ready Pod', value: 'targetPort: http → 80' },
    ],
    prerequisite: '기본 웹앱 배포 후 실행하세요. 요청을 보내는 임시 Pod는 종료되면 삭제됩니다.',
    command: `${LAB_PROD} run netcheck-internal --rm -i --restart=Never --image=busybox:1.37 -- wget -qO- http://demo-web-svc`,
  },
  {
    id: 'web-api',
    title: '웹 API → DB',
    detail: '브라우저(프런트 JS)는 클러스터 밖에서 실행되므로 내부 Service 주소를 직접 호출하지 못하고 같은 호스트의 /api/items 경로로 요청합니다. 클러스터 안의 Nginx가 /api/items를 /items로 바꿔 내부 Service(backend:3000)로 전달합니다. DB 장애로 PostgREST가 readiness 실패 기준에 도달하면 backend EndpointSlice의 Ready 대상이 사라집니다.',
    hops: [
      { label: 'Nginx', value: '/api/items → /items' },
      { label: 'API Service', value: 'backend:3000' },
      { label: '백엔드 목록', value: 'backend EndpointSlice' },
      { label: 'PostgREST', value: 'db-client:5432' },
      { label: 'PostgreSQL', value: 'db-0' },
    ],
    prerequisite: '웹 서비스 구축 예제를 따로 배포해 backend Service가 있어야 합니다.',
    command: `${LAB_PROD} get endpointslice -l kubernetes.io/service-name=backend -o yaml`,
  },
  {
    id: 'egress',
    title: 'Pod → 외부',
    detail: 'DNS가 외부 도메인을 해석하면 Pod의 연결은 CNI와 노드 네트워크를 통해 나갑니다. 실제 출발지 IP는 CNI, 노드 NAT, 클라우드 네트워크 설정에 따라 달라집니다. Egress NetworkPolicy로 제한하려면 해당 정책을 지원하는 네트워크 플러그인이 필요합니다.',
    hops: [
      { label: '클라이언트 Pod', value: 'demo-prod' },
      { label: 'DNS 조회', value: 'example.com' },
      { label: '노드 네트워크', value: 'CNI / 라우팅 / NAT' },
      { label: '외부 서버', value: 'example.com:443' },
    ],
    prerequisite: '기본 웹앱을 배포해 demo-prod 네임스페이스를 준비하세요. 인터넷 연결이 필요합니다.',
    command: `${LAB_PROD} run netcheck-egress --rm -i --restart=Never --image=curlimages/curl:8.17.0 -- curl -fsS --max-time 15 https://example.com/`,
  },
]

export function NetworkFlowGuide() {
  const [activeId, setActiveId] = useState(FLOWS[0].id)
  const id = useId()
  const flow = FLOWS.find((item) => item.id === activeId) ?? FLOWS[0]

  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <h2 id={id} className="font-display flex items-center gap-2 text-base font-semibold">
          <Network aria-hidden="true" className="h-4 w-4 text-[var(--ink-green)]" />
          Kubernetes 네트워크 흐름
        </h2>
        <div role="group" aria-label="트래픽 방향" className="flex flex-wrap gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-1">
          {FLOWS.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={activeId === item.id}
              onClick={() => setActiveId(item.id)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                activeId === item.id
                  ? 'bg-[#6ca88e]/18 text-[var(--ink-green-soft)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {item.title}
            </button>
          ))}
        </div>
      </div>
      <div className="border-t border-[var(--border-hairline)] px-5 py-4 sm:px-6" aria-live="polite">
        <ol className="mb-4 flex flex-col items-stretch gap-1.5 sm:flex-row sm:items-center">
          {flow.hops.map((hop, index) => (
            <li key={hop.label} className="flex min-w-0 flex-1 flex-col items-stretch gap-1.5 sm:flex-row sm:items-center">
              {index > 0 && (
                <>
                  <ArrowRight aria-hidden="true" className="hidden h-4 w-4 shrink-0 text-[var(--ink-green)] sm:block" />
                  <ArrowDown aria-hidden="true" className="ml-3 h-4 w-4 shrink-0 text-[var(--ink-green)] sm:hidden" />
                </>
              )}
              <div className="min-w-0 flex-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-2">
                <div className="text-xs font-semibold">{hop.label}</div>
                <code className="font-mono-tech block wrap-anywhere text-[11px] text-[var(--ink-green-soft)]">{hop.value}</code>
              </div>
            </li>
          ))}
        </ol>
        <p className="max-w-[72ch] text-[13px] leading-relaxed text-[var(--ink-secondary)]">{flow.detail}</p>
        <div className="mt-3 grid gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-3 text-xs leading-relaxed sm:grid-cols-2">
          <div>
            <div className="font-semibold text-[var(--ink-primary)]">클러스터 밖 (브라우저 · curl)</div>
            <p className="mt-0.5 text-[var(--ink-secondary)]">
              <code>backend:3000</code> 같은 내부 Service DNS에 직접 접속할 수 없습니다. <code>http://web.localhost/api/items</code>처럼 외부 도메인·경로로 보내 Ingress와 프록시를 거칩니다.
            </p>
          </div>
          <div>
            <div className="font-semibold text-[var(--ink-primary)]">클러스터 안 (Nginx · 백엔드 · SSR Pod)</div>
            <p className="mt-0.5 text-[var(--ink-secondary)]">
              Docker 네트워크처럼 같은 네임스페이스의 Service 이름(<code>http://backend:3000</code>, <code>db-client:5432</code>)을 호스트명으로 써서 Pod IP 변경과 무관하게 통신합니다.
            </p>
          </div>
        </div>
        <details className="mt-3 text-xs text-[var(--ink-secondary)]">
          <summary className="w-fit cursor-pointer rounded text-[var(--ink-green-soft)]">demo-prod 실습 명령</summary>
          <p className="mt-2 leading-relaxed">{flow.prerequisite}</p>
          <a href={LAB_GUIDE_URL} download="k8s-local-lab.md" className="mt-2 inline-block text-[var(--ink-blue-soft)] underline underline-offset-4">로컬 실습 가이드 내려받기</a>
          <TerminalCommand key={flow.id} label={flow.title} command={flow.command} />
        </details>
      </div>
    </section>
  )
}
