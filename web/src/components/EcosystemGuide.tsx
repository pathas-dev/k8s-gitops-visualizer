import { useId, useState } from 'react'
import { ArrowRight, Layers } from 'lucide-react'

type EcosystemTab = 'pipeline' | 'packaging' | 'compose'

const TABS: ReadonlyArray<{ id: EcosystemTab; label: string }> = [
  { id: 'pipeline', label: '전체 도구 지도 (CI · GitOps · Rancher)' },
  { id: 'packaging', label: 'YAML vs. Kustomize vs. Helm' },
  { id: 'compose', label: 'Docker Compose → K8s 매핑' },
]

const PIPELINE_HOPS = [
  { label: 'CI 빌드', value: 'Dockerfile + BuildKit' },
  { label: '레지스트리', value: 'Docker Hub / Harbor' },
  { label: '선언 저장소', value: 'Git (YAML · Kustomize · Helm)' },
  { label: 'GitOps 동기화', value: 'Argo CD (클러스터 내부 Pull)' },
  { label: '실행 환경', value: 'K8s 클러스터 (k3d / 운영)' },
] as const

const PIPELINE_ROWS = [
  {
    stage: '로컬 개발',
    tools: 'Docker Compose vs. k3d + kubectl',
    role: 'Compose는 단일 PC 개발용 실행, k3d는 Docker 안에서 K8s + GitOps를 검증하는 로컬 클러스터입니다.',
    pitfall: 'Compose 파일은 주로 로컬 개발용으로 쓰고, 운영 배포는 K8s 선언으로 분리하는 것이 일반적입니다.',
  },
  {
    stage: 'CI 이미지 빌드',
    tools: 'GitLab CI · Dockerfile · BuildKit (docker buildx)',
    role: '소스 코드를 바탕으로 이미지를 빌드하고 레이어 스마트 캐시·병렬 처리로 빌드 시간을 단축합니다.',
    pitfall: 'CI 러너는 클러스터 밖에서 이미지를 만들어 푸시하는 Push 단계를 맡습니다.',
  },
  {
    stage: '이미지 저장소',
    tools: 'Docker Hub · Harbor · GHCR',
    role: '여러 K8s 워커 노드가 동일한 컨테이너 이미지를 Pull할 수 있는 공통 보관소입니다.',
    pitfall: '로컬 k3d에서는 k3d image import로 레지스트리 푸시 없이 이미지를 넣을 수도 있습니다.',
  },
  {
    stage: '배포 선언 저장',
    tools: 'Git + YAML / Kustomize / Helm',
    role: '클러스터가 유지해야 할 목표 상태(Desired State)와 변경 이력을 남기는 단일 진실 원천입니다.',
    pitfall: 'Docker 이미지만 새로 푸시하고 Git의 image 태그를 바꾸지 않으면 GitOps 동기화가 시작되지 않습니다.',
  },
  {
    stage: 'GitOps CD',
    tools: 'Argo CD',
    role: 'GitOps는 방법론, Argo CD는 구현체입니다(VCS와 Git의 관계). 클러스터 안에서 Git을 감시해 변경분만 Sync · Self-Heal 합니다.',
    pitfall: '기본 Argo CD는 Harbor가 아니라 Git 저장소의 매니페스트(이미지 태그 등)를 감시합니다.',
  },
  {
    stage: '멀티 클러스터 운영',
    tools: 'Rancher',
    role: 'Argo CD가 앱 배포 자동화를 맡는다면, Rancher는 여러 K8s 클러스터 생성(프로비저닝)·보안/RBAC·모니터링을 통합 관리합니다.',
    pitfall: '단일 로컬 실습 클러스터나 단순 앱 배포만 다룰 때는 Rancher 없이 k3d + Argo CD만으로 충분합니다.',
  },
] as const

const PACKAGING_CARDS = [
  {
    title: '순수 YAML',
    badge: '단순 · 고정값',
    snippet: `spec:\n  replicas: 3\n  template:\n    spec:\n      containers:\n        - image: app:v1.10`,
    pros: '변환 단계 없이 읽히는 그대로 적용됩니다. 단일 환경이나 소규모 서비스에 가장 직관적입니다.',
  },
  {
    title: 'Kustomize (이 프로젝트)',
    badge: '원본 + 패치 오버레이',
    snippet: `# overlays/prod/patch-replicas.yaml\nspec:\n  replicas: 3`,
    pros: '공통 base/ YAML은 그대로 두고 환경별 차이(replicas, host)만 덮어씁니다. 별도 템플릿 문법이 없습니다.',
  },
  {
    title: 'Helm Chart',
    badge: '템플릿 + values.yaml',
    snippet: `spec:\n  replicas: {{ .Values.replicaCount }}\n\n# values-prod.yaml\nreplicaCount: 3`,
    pros: '설정을 변수화해 한 패키지로 여러 환경·팀에 재사용하고 차트 버전별로 배포할 때 유리합니다.',
  },
] as const

const COMPOSE_MAPPINGS = [
  {
    compose: 'services: (웹 / API)',
    k8s: 'Deployment + ReplicaSet + Pod',
    diff: 'Pod 장애 시 자가치유, 무중단 롤링 업데이트, 수평 확장이 자동으로 동작합니다.',
  },
  {
    compose: 'services: (DB)',
    k8s: 'StatefulSet + Headless Service',
    diff: 'Pod가 교체되어도 db-0 같은 고정 이름과 스토리지 연결을 이어 씁니다.',
  },
  {
    compose: 'ports: + 리버스 프록시 nginx',
    k8s: 'Ingress (규칙표) + Ingress Controller',
    diff: 'Traefik/NGINX 컨트롤러가 외부 라우팅을 맡으므로 단순 프록시용 별도 Nginx는 불필요합니다.',
  },
  {
    compose: 'Docker 내부 네트워크 (http://backend:3000)',
    k8s: 'Service (ClusterIP) + 클러스터 DNS',
    diff: 'Pod IP가 바뀌어도 고정 Service 이름으로 클러스터 내부 Pod끼리 안정적으로 통신합니다.',
  },
  {
    compose: '.env / environment:',
    k8s: 'ConfigMap (일반 설정) · Secret (민감 정보)',
    diff: '이미지 밖으로 설정을 분리합니다. 단 Secret의 data는 Base64 인코딩일 뿐 암호화가 아닙니다.',
  },
  {
    compose: 'volumes:',
    k8s: 'PersistentVolumeClaim (PVC) + PV',
    diff: 'Pod와 분리된 저장 공간을 요청해 컨테이너가 재시작·교체되어도 데이터를 보존합니다.',
  },
] as const

export function EcosystemGuide() {
  const [activeTab, setActiveTab] = useState<EcosystemTab>('pipeline')
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-rail)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <div>
          <h2 id={headingId} className="font-display flex items-center gap-2 text-base font-semibold text-[var(--ink-primary)]">
            <Layers aria-hidden="true" className="h-4 w-4 text-[var(--ink-blue)]" />
            실무 도구 역할 지도 &amp; 배포 방식 비교
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
            Docker · CI · GitOps · 패키지 도구들이 각각 어느 위치에서 어떤 책임을 지는지 한눈에 정리합니다.
          </p>
        </div>
        <div
          role="group"
          aria-label="실무 도구 비교 탭"
          className="flex flex-wrap gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-1"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition ${
                activeTab === tab.id
                  ? 'bg-[#7ca4cc]/18 text-[var(--ink-blue-soft)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-[var(--border-hairline)] px-5 py-4 sm:px-6" aria-live="polite">
        {activeTab === 'pipeline' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ol className="flex flex-1 flex-wrap items-center gap-1.5">
                {PIPELINE_HOPS.map((hop, index) => (
                  <li key={hop.label} className="flex min-w-[145px] flex-1 items-center gap-1.5">
                    {index > 0 && <ArrowRight aria-hidden="true" className="hidden h-3.5 w-3.5 shrink-0 text-[var(--ink-blue)] sm:block" />}
                    <div className="w-full rounded border border-[var(--border-hairline)] bg-[var(--bg-well)] px-2.5 py-2">
                      <div className="text-[11px] font-semibold text-[var(--ink-primary)]">{hop.label}</div>
                      <div className="font-mono-tech mt-0.5 text-[11px] text-[var(--ink-blue-soft)]">{hop.value}</div>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="rounded border border-[#a996c1]/35 bg-[#a996c1]/10 px-3 py-2 text-xs">
                <div className="font-semibold text-[var(--ink-primary)]">보조 운영 축 · Rancher</div>
                <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">여러 K8s 클러스터 생성 · 보안 · 통합 관리</div>
              </div>
            </div>

            <div className="hud-scroll overflow-x-auto rounded-md border border-[var(--border-hairline)]">
              <table className="w-full min-w-[680px] text-left text-xs leading-relaxed">
                <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-well)] font-mono-tech text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  <tr>
                    <th className="px-4 py-2.5">단계</th>
                    <th className="px-4 py-2.5">대표 도구</th>
                    <th className="px-4 py-2.5">핵심 역할</th>
                    <th className="px-4 py-2.5">헷갈리기 쉬운 점</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {PIPELINE_ROWS.map((row) => (
                    <tr key={row.stage}>
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-[var(--ink-primary)]">{row.stage}</td>
                      <td className="font-mono-tech whitespace-nowrap px-4 py-2.5 text-[11.5px] text-[var(--ink-blue-soft)]">{row.tools}</td>
                      <td className="px-4 py-2.5 text-[var(--ink-secondary)]">{row.role}</td>
                      <td className="px-4 py-2.5 text-[var(--ink-amber-soft)]">{row.pitfall}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'packaging' && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {PACKAGING_CARDS.map((card) => (
                <div key={card.title} className="flex flex-col rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{card.title}</h3>
                    <span className="font-mono-tech rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[10.5px] text-[var(--ink-blue-soft)]">
                      {card.badge}
                    </span>
                  </div>
                  <pre className="font-mono-tech mt-2.5 overflow-x-auto rounded border border-[var(--border-hairline)] bg-[var(--bg-rail)] p-2.5 text-[11.5px] leading-relaxed text-[var(--ink-green-soft)]">
                    <code>{card.snippet}</code>
                  </pre>
                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">{card.pros}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-3.5 text-xs leading-relaxed">
                <div className="font-semibold text-[var(--ink-primary)]">변수(값)는 언제, 어디서 주입되나요?</div>
                <p className="mt-1 text-[var(--ink-secondary)]">
                  Argo CD가 Git 저장소를 읽어 클러스터에 적용하기 <strong>직전</strong>에{' '}
                  <code>kustomize build</code> 또는 <code>helm template</code>(저장소의 <code>values.yaml</code>과 Argo CD 파라미터 반영)을 실행해 완성된 순수 YAML을 만든 뒤 Kubernetes API에 전달합니다.
                </p>
              </div>
              <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] p-3.5 text-xs leading-relaxed">
                <div className="font-semibold text-[var(--ink-primary)]">복잡하지 않다면 무엇을 선택할까요?</div>
                <p className="mt-1 text-[var(--ink-secondary)]">
                  단순한 프로젝트나 소수 서비스라면 순수 YAML이나 Kustomize만으로도 충분합니다. 여러 환경에 같은 앱 구조를 반복 패키징하고 버전별로 배포해야 할 때 Helm을 도입하는 것이 합리적입니다.
                </p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'compose' && (
          <div className="space-y-3">
            <div className="hud-scroll overflow-x-auto rounded-md border border-[var(--border-hairline)]">
              <table className="w-full min-w-[640px] text-left text-xs leading-relaxed">
                <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-well)] font-mono-tech text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                  <tr>
                    <th className="px-4 py-2.5">Docker Compose</th>
                    <th className="px-4 py-2.5">Kubernetes 대응 리소스</th>
                    <th className="px-4 py-2.5">핵심 차이점</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {COMPOSE_MAPPINGS.map((row) => (
                    <tr key={row.compose}>
                      <td className="font-mono-tech whitespace-nowrap px-4 py-2.5 text-[11.5px] text-[var(--ink-sand-soft)]">{row.compose}</td>
                      <td className="font-mono-tech whitespace-nowrap px-4 py-2.5 text-[11.5px] text-[var(--ink-green-soft)]">{row.k8s}</td>
                      <td className="px-4 py-2.5 text-[var(--ink-secondary)]">{row.diff}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-well)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
              <strong className="text-[var(--ink-primary)]">개발과 운영의 분리:</strong> 로컬 개발은 가벼운 <code>docker-compose.yml</code>로 빠르게 돌리고, 운영 배포는 다중 노드 자가치유·확장·Git 이력 추적이 가능한 Kubernetes YAML(+GitOps)로 관리하는 것이 실무 표준입니다.
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
