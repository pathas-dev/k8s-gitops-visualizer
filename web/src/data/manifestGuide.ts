import type { ResourceKind } from '../types/topology'

export type ManifestLayer = 'workload' | 'network' | 'config' | 'gitops'

export type FieldCategory =
  | '식별'
  | '연결 고리'
  | '배포 전략'
  | '안정성'
  | '스케일링'
  | '설정 주입'
  | 'GitOps 정책'

export interface ManifestFieldAnnotation {
  id: string
  startLine: number
  endLine: number
  fieldPath: string
  label: string
  category: FieldCategory
  required: boolean
  what: string
  why: string
  pitfall?: string
}

export interface NestingRing {
  label: string
  sublabel: string
  accent: string
  annotationId: string
}

export interface WiringConnection {
  fromField: string
  toTarget: string
  mechanism: string
  accent: string
}

export interface ManifestGuideItem {
  id: ResourceKind
  kind: string
  koreanTitle: string
  apiVersion: string
  layer: ManifestLayer
  accent: string
  tagline: string
  whyItExists: string
  withoutIt: string
  keyTakeaway: string
  controls: string[]
  controlledBy: string[]
  relatedScenarioId: string
  relatedScenarioLabel: string
  nestingLayers: NestingRing[]
  wiring: WiringConnection[]
  yaml: string
  annotations: ManifestFieldAnnotation[]
}

export interface UniversalSection {
  key: string
  role: string
  description: string
  accent: string
}

export const UNIVERSAL_SECTIONS: UniversalSection[] = [
  {
    key: 'apiVersion',
    role: 'API 스키마 그룹',
    description: '어떤 API 그룹·버전으로 이 리소스를 해석할지 K8s API 서버에 알립니다 (예: v1, apps/v1).',
    accent: '#49b3f2',
  },
  {
    key: 'kind',
    role: '리소스 타입 선언',
    description: '만들고자 하는 쿠버네티스 오브젝트의 정확한 종류입니다 (Pod, Deployment, Service 등).',
    accent: '#2ec28b',
  },
  {
    key: 'metadata',
    role: '이름 · 네임스페이스 · 라벨',
    description: '리소스를 고유하게 식별하고, labels로 Service/ReplicaSet 같은 다른 리소스와 연결되는 주소표입니다.',
    accent: '#c5a880',
  },
  {
    key: 'spec',
    role: '목표 상태 (Desired State)',
    description: '우리가 원하는 최종 상태를 선언하는 본문입니다. 컨트롤러는 실제 클러스터를 이 spec과 일치시킵니다.',
    accent: '#e8a838',
  },
  {
    key: 'status (자동)',
    role: '현재 실제 상태 (Read-Only)',
    description: 'YAML에 직접 쓰지 않으며 컨트롤러가 실시간으로 기록합니다. spec과 status의 차이가 곧 복구 대상입니다.',
    accent: '#9aa7b8',
  },
]

export const MANIFEST_GUIDE_ITEMS: ManifestGuideItem[] = [
  {
    id: 'pod',
    kind: 'Pod',
    koreanTitle: '최소 실행 단위 (컨테이너 래퍼)',
    apiVersion: 'v1',
    layer: 'workload',
    accent: '#2ec28b',
    tagline: '컨테이너 1개 이상을 감싸 같은 네트워크 IP와 볼륨을 공유하게 만드는 최소 스케줄링 단위',
    whyItExists:
      '컨테이너를 직접 띄우지 않고 Pod로 감싸야 Kubernetes 스케줄러가 노드 배치, 헬스 프로브, 네트워크 IP 할당을 일관되게 제어할 수 있습니다.',
    withoutIt:
      '노드 장애가 나거나 IP가 바뀔 때 컨테이너 간 사이드카 공유나 헬스체크 기반 트래픽 격리를 표준화할 수 없습니다.',
    keyTakeaway:
      'Pod는 소모품(Ephemeral)입니다. 직접 배포하지 않고 상위 Deployment/ReplicaSet의 spec.template 안에서 설계도 형태로 작성합니다.',
    controls: ['Container Runtime (web:8080)'],
    controlledBy: ['ReplicaSet', 'Service (라벨 선택)'],
    relatedScenarioId: 'pod-self-heal',
    relatedScenarioLabel: '2. Pod 장애 주입 & 자가치유',
    nestingLayers: [
      {
        label: 'Pod (v1)',
        sublabel: '고유 Pod IP · 노드 배치 단위',
        accent: '#2ec28b',
        annotationId: 'pod-meta',
      },
      {
        label: 'spec.containers[]',
        sublabel: '실행할 이미지 · 포트 · 리소스 한도',
        accent: '#49b3f2',
        annotationId: 'pod-containers',
      },
      {
        label: 'readinessProbe',
        sublabel: '트래픽 유입 허용 기준 (/healthz)',
        accent: '#c5a880',
        annotationId: 'pod-probe',
      },
    ],
    wiring: [
      {
        fromField: 'metadata.labels (app: demo-web)',
        toTarget: 'Service & ReplicaSet',
        mechanism: 'Label Selector 일치 대상',
        accent: '#2ec28b',
      },
      {
        fromField: 'readinessProbe (/healthz:8080)',
        toTarget: 'Service Endpoints',
        mechanism: '성공 시에만 트래픽 수신',
        accent: '#49b3f2',
      },
    ],
    yaml: `apiVersion: v1
kind: Pod
metadata:
  name: demo-web-7f9c8b4d-ax92k
  namespace: demo-prod
  labels:
    app: demo-web
spec:
  containers:
    - name: web
      image: ghcr.io/demo/web-echo:v1.4.2
      ports:
        - containerPort: 8080
      resources:
        requests:
          cpu: 100m
          memory: 128Mi
        limits:
          memory: 256Mi
      readinessProbe:
        httpGet:
          path: /healthz
          port: 8080
        periodSeconds: 3`,
    annotations: [
      {
        id: 'pod-kind',
        startLine: 1,
        endLine: 2,
        fieldPath: 'apiVersion / kind',
        label: '코어 API 선언',
        category: '식별',
        required: true,
        what: 'Kubernetes 핵심 API(v1)의 Pod 리소스임을 선언합니다.',
        why: 'Pod는 초기 코어 그룹에 속해 그룹명 없이 v1만 사용합니다.',
      },
      {
        id: 'pod-meta',
        startLine: 3,
        endLine: 7,
        fieldPath: 'metadata.labels',
        label: '식별 & 라벨 태그',
        category: '연결 고리',
        required: true,
        what: 'Pod 이름, 속한 네임스페이스, 그리고 검색용 키-값 쌍인 labels를 부여합니다.',
        why: 'Service와 ReplicaSet은 Pod 이름이 아니라 labels(app: demo-web)를 보고 소속 Pod를 찾아냅니다.',
        pitfall: '네임스페이스와 라벨이 어긋나면 Pod가 살아 있어도 Service 트래픽을 전혀 받지 못합니다.',
      },
      {
        id: 'pod-containers',
        startLine: 8,
        endLine: 13,
        fieldPath: 'spec.containers',
        label: '컨테이너 스펙',
        category: '식별',
        required: true,
        what: '실제 실행할 컨테이너 이미지, 버전 태그, 컨테이너 내부 리슨 포트를 정의합니다.',
        why: 'containerPort는 문서화 겸 Service targetPort 매핑 기준이 됩니다.',
        pitfall: 'latest 태그 대신 v1.4.2처럼 불변 태그를 써야 롤백과 GitOps 추적이 가능합니다.',
      },
      {
        id: 'pod-resources',
        startLine: 14,
        endLine: 19,
        fieldPath: 'spec.containers[].resources',
        label: 'CPU/메모리 할당량',
        category: '안정성',
        required: false,
        what: 'requests(최소 보장량)와 limits(최대 상한선)를 지정합니다.',
        why: '스케줄러가 어느 워커 노드에 배치할지 계산하고, HPA가 CPU %를 계산할 때 분모 기준이 됩니다.',
        pitfall: 'requests.cpu가 비어 있으면 HPA(CPU % 기준)가 동작하지 않습니다.',
      },
      {
        id: 'pod-probe',
        startLine: 20,
        endLine: 24,
        fieldPath: 'spec.containers[].readinessProbe',
        label: '준비 상태 프로브',
        category: '안정성',
        required: false,
        what: '3초마다 /healthz에 HTTP GET 요청을 보내 200 OK가 오는지 검사합니다.',
        why: '부팅 중이거나 장애가 난 Pod를 Service Endpoint에서 즉시 제외해 무중단 배포를 보장합니다.',
      },
    ],
  },
  {
    id: 'replicaset',
    kind: 'ReplicaSet',
    koreanTitle: '개수 유지 & 자가치유 컨트롤러',
    apiVersion: 'apps/v1',
    layer: 'workload',
    accent: '#c5a880',
    tagline: '지정한 Pod 복제본 수(replicas)가 항상 살아 있도록 감시하고 부족하면 재생성하는 컨트롤러',
    whyItExists:
      '단독 Pod가 죽으면 그대로 사라지지만, ReplicaSet은 현재 Pod 수를 계속 세어 목표 개수(replicas)와 다르면 즉시 새로 띄워 자가치유합니다.',
    withoutIt:
      '노드 재부팅이나 OOMKill로 Pod가 종료될 때마다 사람이 수동으로 kubectl run을 다시 쳐야 합니다.',
    keyTakeaway:
      '보통은 Deployment가 버전을 바꿀 때마다 ReplicaSet을 자동 생성·관리하므로, 개발자가 ReplicaSet YAML을 직접 배포할 일은 거의 없습니다.',
    controls: ['Pod (복제본 생성/삭제)'],
    controlledBy: ['Deployment (ownerReferences)'],
    relatedScenarioId: 'pod-self-heal',
    relatedScenarioLabel: '2. Pod 장애 주입 & 자가치유',
    nestingLayers: [
      {
        label: 'ReplicaSet (apps/v1)',
        sublabel: '목표 replicas: 2 감시 루프',
        accent: '#c5a880',
        annotationId: 'rs-replicas',
      },
      {
        label: 'spec.selector.matchLabels',
        sublabel: '관리 대상 Pod 검색 조건',
        accent: '#49b3f2',
        annotationId: 'rs-selector',
      },
      {
        label: 'spec.template',
        sublabel: '부족할 때 찍어낼 Pod 설계도',
        accent: '#2ec28b',
        annotationId: 'rs-template',
      },
    ],
    wiring: [
      {
        fromField: 'metadata.ownerReferences',
        toTarget: 'Deployment (demo-web)',
        mechanism: '상위 소유자 연결 (GC 자동 정리)',
        accent: '#c5a880',
      },
      {
        fromField: 'spec.selector.matchLabels',
        toTarget: 'spec.template.metadata.labels',
        mechanism: '반드시 일치해야 새 Pod를 인식',
        accent: '#49b3f2',
      },
    ],
    yaml: `apiVersion: apps/v1
kind: ReplicaSet
metadata:
  name: demo-web-7f9c8b4d
  namespace: demo-prod
  ownerReferences:
    - kind: Deployment
      name: demo-web
spec:
  replicas: 2
  selector:
    matchLabels:
      app: demo-web
  template:
    metadata:
      labels:
        app: demo-web
    spec:
      containers:
        - name: web
          image: ghcr.io/demo/web-echo:v1.4.2`,
    annotations: [
      {
        id: 'rs-kind',
        startLine: 1,
        endLine: 2,
        fieldPath: 'apiVersion / kind',
        label: 'apps/v1 워크로드 선언',
        category: '식별',
        required: true,
        what: 'apps/v1 그룹에 속한 ReplicaSet 리소스임을 선언합니다.',
        why: '워크로드 컨트롤러(Deployment, ReplicaSet, StatefulSet)는 대부분 apps/v1에 위치합니다.',
      },
      {
        id: 'rs-owner',
        startLine: 3,
        endLine: 8,
        fieldPath: 'metadata.ownerReferences',
        label: '소유자 참조 (OwnerRef)',
        category: '연결 고리',
        required: false,
        what: '이 ReplicaSet을 누가 생성하고 소유하는지(Deployment demo-web) 기록합니다.',
        why: 'Deployment를 삭제하면 K8s 가비지 컬렉터가 하위 ReplicaSet과 Pod까지 연쇄 정리할 수 있게 합니다.',
      },
      {
        id: 'rs-replicas',
        startLine: 9,
        endLine: 10,
        fieldPath: 'spec.replicas',
        label: '목표 복제본 수',
        category: '스케일링',
        required: true,
        what: '동시에 실행 상태로 유지해야 하는 Pod 개수를 지정합니다.',
        why: '컨트롤러 루프가 Ready Pod 수를 비교해 부족하면 생성, 초과하면 종료합니다.',
      },
      {
        id: 'rs-selector',
        startLine: 11,
        endLine: 13,
        fieldPath: 'spec.selector.matchLabels',
        label: '관리 대상 셀렉터',
        category: '연결 고리',
        required: true,
        what: 'ReplicaSet이 자신의 소속으로 집계할 Pod 라벨 필터입니다.',
        why: '템플릿과 독립적으로 클러스터 내 해당 라벨의 Pod 수를 세어 과부족을 판단합니다.',
        pitfall: '같은 네임스페이스에서 다른 워크로드와 matchLabels가 겹치면 남의 Pod를 대신 삭제할 수 있습니다.',
      },
      {
        id: 'rs-template',
        startLine: 14,
        endLine: 21,
        fieldPath: 'spec.template',
        label: '내장 Pod 설계도',
        category: '설정 주입',
        required: true,
        what: '새 Pod가 필요할 때 복제해서 찍어내는 Pod 스펙 템플릿입니다.',
        why: 'template.metadata.labels는 반드시 위의 selector.matchLabels를 포함해야 API 검증을 통과합니다.',
      },
    ],
  },
  {
    id: 'deployment',
    kind: 'Deployment',
    koreanTitle: '선언형 롤링 배포 & 롤백 총괄',
    apiVersion: 'apps/v1',
    layer: 'workload',
    accent: '#c5a880',
    tagline: '버전별 ReplicaSet 여러 개를 교체·조율해 무중단 배포(RollingUpdate)와 롤백을 책임지는 실무 표준 워크로드',
    whyItExists:
      'ReplicaSet은 "개수"만 맞출 뿐 이미지 버전을 점진적으로 바꾸는 기능은 없습니다. Deployment가 구버전 ReplicaSet과 신버전 ReplicaSet 사이를 교차 스케일링해 무중단 업데이트를 수행합니다.',
    withoutIt:
      'v1.4.2에서 v1.5.0으로 올릴 때 기존 Pod를 한꺼번에 끄거나 수동으로 새 ReplicaSet을 만들어 트래픽을 옮겨야 합니다.',
    keyTakeaway:
      '실무에서 무상태(Stateless) 웹 서비스는 거의 항상 Deployment로 작성합니다. maxUnavailable: 0 + readinessProbe 조합이 무중단의 핵심입니다.',
    controls: ['ReplicaSet (구버전/신버전 조율)', 'Pod Template'],
    controlledBy: ['Argo CD Application', 'HPA (scaleTargetRef)'],
    relatedScenarioId: 'rolling-update-rollback',
    relatedScenarioLabel: '4. 무중단 롤링 업데이트 & 롤백',
    nestingLayers: [
      {
        label: 'Deployment (demo-web)',
        sublabel: '롤링 전략 (maxSurge: 1) · 리비전 이력',
        accent: '#c5a880',
        annotationId: 'dep-strategy',
      },
      {
        label: '자동 관리되는 ReplicaSet',
        sublabel: 'selector.matchLabels로 연결된 버전별 RS',
        accent: '#49b3f2',
        annotationId: 'dep-selector',
      },
      {
        label: 'spec.template (Pod Blueprint)',
        sublabel: '이미지 버전(v1.4.2) · envFrom ConfigMap',
        accent: '#2ec28b',
        annotationId: 'dep-template',
      },
    ],
    wiring: [
      {
        fromField: 'spec.selector.matchLabels',
        toTarget: 'ReplicaSet & Pod labels',
        mechanism: '버전과 무관한 공통 앱 식별자',
        accent: '#c5a880',
      },
      {
        fromField: 'envFrom.configMapRef.name',
        toTarget: 'ConfigMap (demo-web-config)',
        mechanism: '환경 변수 일괄 주입',
        accent: '#49b3f2',
      },
      {
        fromField: 'metadata.name (demo-web)',
        toTarget: 'HPA scaleTargetRef',
        mechanism: 'HPA가 replicas를 동적 조절',
        accent: '#e8a838',
      },
    ],
    yaml: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: demo-web
  namespace: demo-prod
spec:
  replicas: 2
  revisionHistoryLimit: 5
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: demo-web
  template:
    metadata:
      labels:
        app: demo-web
    spec:
      containers:
        - name: web
          image: ghcr.io/demo/web-echo:v1.4.2
          envFrom:
            - configMapRef:
                name: demo-web-config`,
    annotations: [
      {
        id: 'dep-meta',
        startLine: 1,
        endLine: 5,
        fieldPath: 'apiVersion / kind / metadata',
        label: 'Deployment 식별',
        category: '식별',
        required: true,
        what: 'demo-prod 네임스페이스 안에 demo-web이라는 이름의 Deployment를 선언합니다.',
        why: 'HPA의 scaleTargetRef와 Argo CD 리소스 추적이 이 name을 기준으로 매칭됩니다.',
      },
      {
        id: 'dep-replicas',
        startLine: 6,
        endLine: 8,
        fieldPath: 'spec.replicas / revisionHistoryLimit',
        label: '레플리카 & 롤백 이력',
        category: '스케일링',
        required: true,
        what: '원하는 Pod 개수(2)와 롤백용으로 보관할 이전 ReplicaSet 이력 수(5)를 지정합니다.',
        why: 'HPA를 같이 쓸 때는 GitOps에서 spec.replicas 충돌을 피하기 위해 Argo CD ignoreDifferences나 replicas 생략 패턴을 쓰기도 합니다.',
      },
      {
        id: 'dep-strategy',
        startLine: 9,
        endLine: 13,
        fieldPath: 'spec.strategy.rollingUpdate',
        label: '무중단 롤링 전략',
        category: '배포 전략',
        required: false,
        what: '새 버전을 최대 1개 먼저 띄우고(maxSurge: 1), 기존 정상 Pod는 단 1개도 먼저 끄지 않습니다(maxUnavailable: 0).',
        why: '새 Pod가 readinessProbe를 통과하기 전에는 구버전이 100% 유지되므로 불량 이미지가 올라와도 서비스가 죽지 않습니다.',
      },
      {
        id: 'dep-selector',
        startLine: 14,
        endLine: 16,
        fieldPath: 'spec.selector.matchLabels',
        label: '불변 셀렉터',
        category: '연결 고리',
        required: true,
        what: 'Deployment가 관리하는 모든 ReplicaSet과 Pod를 묶는 기준 라벨입니다.',
        why: 'Deployment 생성 후에는 matchLabels를 변경할 수 없습니다(Immutable).',
        pitfall: '이미지와 무관한 라벨(app: demo-web)만 넣고 version 태그는 템플릿에만 두어야 무중단 교체가 됩니다.',
      },
      {
        id: 'dep-template',
        startLine: 17,
        endLine: 27,
        fieldPath: 'spec.template',
        label: 'Pod 템플릿 & 설정 주입',
        category: '설정 주입',
        required: true,
        what: 'Pod 라벨, 컨테이너 이미지 태그, 그리고 demo-web-config ConfigMap 마운트 구성을 담습니다.',
        why: '이 template 내부가 1글자라도 바뀌면 Deployment가 해시값을 새로 계산해 신버전 ReplicaSet으로 롤링 업데이트를 시작합니다.',
        pitfall: 'ConfigMap의 내용만 바뀌고 Deployment template이 그대로면 기존 Pod는 자동 재시작되지 않습니다.',
      },
    ],
  },
  {
    id: 'service',
    kind: 'Service',
    koreanTitle: '고정 가상 IP & 로드밸런서',
    apiVersion: 'v1',
    layer: 'network',
    accent: '#2ec28b',
    tagline: '수시로 생성·삭제되며 IP가 바뀌는 Pod들 앞에 고정 DNS 이름과 가상 IP(ClusterIP)를 세워주는 내부 로드밸런서',
    whyItExists:
      'Pod는 자가치유나 오토스케일될 때마다 IP가 바뀝니다. Service는 변하지 않는 단일 엔드포인트(demo-web-svc)와 라벨 기반 자동 로드밸런싱을 제공합니다.',
    withoutIt:
      'Ingress나 다른 마이크로서비스가 개별 Pod IP 목록을 매초 추적해서 직접 호출해야 하므로 통신이 불가능해집니다.',
    keyTakeaway:
      'Service는 Pod를 직접 가리키지 않고 spec.selector로 라벨이 맞고 Ready 상태인 Pod들의 Endpoints 목록만 실시간으로 유지합니다.',
    controls: ['Endpoints 자동 갱신', 'Ready Pod 트래픽 분산'],
    controlledBy: ['Ingress (backend.service)'],
    relatedScenarioId: 'canary-release',
    relatedScenarioLabel: '5. Canary 점진 배포 (90/10)',
    nestingLayers: [
      {
        label: 'Service VIP (ClusterIP)',
        sublabel: '고정 클러스터 내부 IP & DNS (demo-web-svc)',
        accent: '#2ec28b',
        annotationId: 'svc-type',
      },
      {
        label: 'spec.selector (app: demo-web)',
        sublabel: 'Ready Pod만 골라내는 동적 필터',
        accent: '#49b3f2',
        annotationId: 'svc-selector',
      },
      {
        label: 'spec.ports (80 -> 8080)',
        sublabel: '외부 노출 포트와 컨테이너 포트 변환',
        accent: '#c5a880',
        annotationId: 'svc-ports',
      },
    ],
    wiring: [
      {
        fromField: 'spec.selector (app: demo-web)',
        toTarget: 'Pod metadata.labels',
        mechanism: 'Ready=True Pod만 Endpoints에 등록',
        accent: '#2ec28b',
      },
      {
        fromField: 'metadata.name + ports[].port',
        toTarget: 'Ingress backend.service',
        mechanism: 'L7 라우팅의 목적지 서비스',
        accent: '#49b3f2',
      },
    ],
    yaml: `apiVersion: v1
kind: Service
metadata:
  name: demo-web-svc
  namespace: demo-prod
spec:
  type: ClusterIP
  selector:
    app: demo-web
  ports:
    - name: http
      port: 80
      targetPort: 8080`,
    annotations: [
      {
        id: 'svc-meta',
        startLine: 1,
        endLine: 5,
        fieldPath: 'apiVersion / kind / metadata',
        label: '고정 DNS 주소 등록',
        category: '식별',
        required: true,
        what: '클러스터 내부에서 demo-web-svc.demo-prod.svc.cluster.local 도메인으로 접근할 수 있는 Service 이름을 정합니다.',
        why: 'Ingress나 내부 앱은 Pod IP가 아니라 이 고정 Service 이름만 바라보면 됩니다.',
      },
      {
        id: 'svc-type',
        startLine: 6,
        endLine: 7,
        fieldPath: 'spec.type',
        label: '서비스 노출 타입',
        category: '연결 고리',
        required: false,
        what: '클러스터 내부 전용 가상 IP(ClusterIP)로 생성합니다 (생략 시 기본값도 ClusterIP).',
        why: '외부 HTTP 노출은 Ingress에 맡기고 Service는 내부 백엔드 그룹 역할만 맡기는 것이 표준 아키텍처입니다.',
      },
      {
        id: 'svc-selector',
        startLine: 8,
        endLine: 9,
        fieldPath: 'spec.selector',
        label: '백엔드 Pod 셀렉터',
        category: '연결 고리',
        required: true,
        what: 'labels에 app: demo-web가 포함된 모든 Pod를 찾아 트래픽 대상으로 묶습니다.',
        why: '새 Pod가 뜨거나 기존 Pod가 Terminating 되면 kube-proxy/Endpoints가 1초 내에 트래픽 목록을 갱신합니다.',
        pitfall: 'selector 오타 1글자만 나도 Service는 에러 없이 생성되지만 Endpoints가 비어 503 오류가 발생합니다.',
      },
      {
        id: 'svc-ports',
        startLine: 10,
        endLine: 13,
        fieldPath: 'spec.ports',
        label: '포트 매핑 (80 → 8080)',
        category: '연결 고리',
        required: true,
        what: '클라이언트가 호출하는 Service 포트(80)를 실제 Pod 컨테이너가 리슨 중인 포트(8080)로 전달합니다.',
        why: '컨테이너 내부 포트가 앱마다 달라도 호출 측(Ingress 등)은 표준 80 포트로 통일할 수 있습니다.',
      },
    ],
  },
  {
    id: 'ingress',
    kind: 'Ingress',
    koreanTitle: '외부 HTTP/HTTPS 도메인 라우터',
    apiVersion: 'networking.k8s.io/v1',
    layer: 'network',
    accent: '#2ec28b',
    tagline: '클러스터 밖에서 들어오는 HTTP(S) 요청을 도메인(host)과 경로(path)별로 알맞은 내부 Service로 안내하는 L7 관문',
    whyItExists:
      '서비스마다 클라우드 LoadBalancer를 붙이면 비용과 공인 IP가 폭증합니다. Ingress는 단 하나의 진입점(Traefik/NGINX) 뒤에서 여러 도메인과 경로를 라우팅합니다.',
    withoutIt:
      '각 Service마다 NodePort나 별도 로드밸런서를 열어야 하고, TLS 인증서 종료나 도메인 기반 분기가 분산됩니다.',
    keyTakeaway:
      'Ingress YAML은 "규칙(Rule)"일 뿐이며, 실제 트래픽을 전달하려면 클러스터 안에 k3d 기본 Traefik 같은 Ingress Controller가 떠 있어야 합니다.',
    controls: ['HTTP L7 라우팅 → Service'],
    controlledBy: ['Ingress Controller (Traefik / NGINX)'],
    relatedScenarioId: 'kustomize-preview',
    relatedScenarioLabel: '7. Kustomize 멀티 환경 (Prod · Preview)',
    nestingLayers: [
      {
        label: 'Ingress Controller (Traefik)',
        sublabel: 'ingressClassName으로 구현체 선택',
        accent: '#49b3f2',
        annotationId: 'ing-class',
      },
      {
        label: 'spec.rules[].host',
        sublabel: '도메인 (prod.localhost) 매칭',
        accent: '#2ec28b',
        annotationId: 'ing-host',
      },
      {
        label: 'paths[].backend.service',
        sublabel: '내부 Service (demo-web-svc:80) 연결',
        accent: '#c5a880',
        annotationId: 'ing-backend',
      },
    ],
    wiring: [
      {
        fromField: 'spec.rules[].host (prod.localhost)',
        toTarget: '외부 HTTP Host 헤더',
        mechanism: '요청 도메인별 라우팅 분기',
        accent: '#2ec28b',
      },
      {
        fromField: 'backend.service (demo-web-svc:80)',
        toTarget: 'Service (demo-web-svc)',
        mechanism: '내부 ClusterIP 포워딩',
        accent: '#49b3f2',
      },
    ],
    yaml: `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: demo-web-ingress
  namespace: demo-prod
  annotations:
    traefik.ingress.kubernetes.io/router.entrypoints: web
spec:
  ingressClassName: traefik
  rules:
    - host: prod.localhost
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: demo-web-svc
                port:
                  number: 80`,
    annotations: [
      {
        id: 'ing-meta',
        startLine: 1,
        endLine: 7,
        fieldPath: 'metadata.annotations',
        label: '인그레스 컨트롤러 어노테이션',
        category: '연결 고리',
        required: false,
        what: 'Ingress 리소스를 식별하고 Traefik/NGINX 전용 세부 옵션(entrypoints, 트래픽 가중치 등)을 전달합니다.',
        why: '표준 Ingress 스펙에 없는 카나리 비율, 리다이렉트, TLS 세부 옵션을 annotations로 확장합니다.',
      },
      {
        id: 'ing-class',
        startLine: 8,
        endLine: 9,
        fieldPath: 'spec.ingressClassName',
        label: '컨트롤러 클래스 지정',
        category: '식별',
        required: false,
        what: '이 규칙을 처리할 Ingress Controller 종류(k3d 기본 내장 traefik 등)를 선택합니다.',
        why: '클러스터에 여러 인그레스 컨트롤러가 공존할 때 어떤 컨트롤러가 규칙을 읽을지 명확히 구분합니다.',
      },
      {
        id: 'ing-host',
        startLine: 10,
        endLine: 15,
        fieldPath: 'spec.rules[].http.paths',
        label: '호스트 & URL 경로 매칭',
        category: '연결 고리',
        required: true,
        what: 'Host 헤더가 prod.localhost이고 경로가 / 로 시작(Prefix)하는 요청을 매칭합니다.',
        why: 'Kustomize 오버레이로 host만 preview.localhost로 패치하면 동일 앱으로 격리된 Preview 도메인을 만들 수 있습니다.',
      },
      {
        id: 'ing-backend',
        startLine: 16,
        endLine: 20,
        fieldPath: 'backend.service',
        label: '목적지 Service 연결',
        category: '연결 고리',
        required: true,
        what: '매칭된 요청을 같은 네임스페이스의 demo-web-svc:80 으로 넘깁니다.',
        why: 'Ingress가 직접 Pod를 찾지 않고 Service에 위임해, Pod 수가 변해도 Ingress 규칙을 고칠 필요가 없습니다.',
        pitfall: 'backend.service.port.number는 Pod의 targetPort(8080)가 아니라 Service의 port(80)를 써야 합니다.',
      },
    ],
  },
  {
    id: 'configmap',
    kind: 'ConfigMap',
    koreanTitle: '환경 설정 분리 저장소',
    apiVersion: 'v1',
    layer: 'config',
    accent: '#c5a880',
    tagline: '환경별 설정값(포트, 로그 레벨, 기능 플래그)을 컨테이너 이미지 밖으로 분리해 키-값 쌍으로 보관하는 리소스',
    whyItExists:
      '같은 도커 이미지를 dev · preview · prod 환경에 재사용하려면 환경에 따라 바뀌는 설정만 이미지 밖에서 주입해야 합니다.',
    withoutIt:
      '로그 레벨이나 연결 포트 하나를 바꿀 때마다 매번 앱 소스코드를 고치고 컨테이너 이미지를 새로 빌드해야 합니다.',
    keyTakeaway:
      '비밀번호·API 키처럼 민감한 정보는 ConfigMap이 아니라 Secret(또는 External Secrets)에 저장해야 합니다.',
    controls: ['Deployment envFrom / Volume 주입'],
    controlledBy: ['Argo CD / Kustomize configMapGenerator'],
    relatedScenarioId: 'config-crashloop',
    relatedScenarioLabel: '8. ConfigMap 오류 & 장애 복구',
    nestingLayers: [
      {
        label: 'ConfigMap (demo-web-config)',
        sublabel: '네임스페이스 범위 키-값 저장소',
        accent: '#c5a880',
        annotationId: 'cfg-meta',
      },
      {
        label: 'data (키-값 / 멀티라인 파일)',
        sublabel: '환경변수(envFrom) 또는 파일 마운트',
        accent: '#49b3f2',
        annotationId: 'cfg-data',
      },
    ],
    wiring: [
      {
        fromField: 'metadata.name (demo-web-config)',
        toTarget: 'Deployment spec.template...envFrom',
        mechanism: 'Pod 기동 시 환경변수로 주입',
        accent: '#c5a880',
      },
      {
        fromField: 'data (UPSTREAM_PORT 등)',
        toTarget: 'Container 프로세스 env',
        mechanism: 'OS 환경변수 또는 /etc/config 파일',
        accent: '#49b3f2',
      },
    ],
    yaml: `apiVersion: v1
kind: ConfigMap
metadata:
  name: demo-web-config
  namespace: demo-prod
data:
  UPSTREAM_PORT: "8080"
  LOG_LEVEL: "info"
  APP_ENV: "production"
  FEATURE_FLAGS: |
    canary=false
    health_endpoint=/healthz`,
    annotations: [
      {
        id: 'cfg-meta',
        startLine: 1,
        endLine: 5,
        fieldPath: 'apiVersion / kind / metadata',
        label: 'ConfigMap 식별',
        category: '식별',
        required: true,
        what: '같은 네임스페이스 안의 Deployment/Pod가 참조할 이름(demo-web-config)을 정의합니다.',
        why: 'ConfigMap은 네임스페이스 단위 리소스라 demo-prod와 demo-preview에 같은 이름으로 서로 다른 값을 둘 수 있습니다.',
      },
      {
        id: 'cfg-data',
        startLine: 6,
        endLine: 9,
        fieldPath: 'data (키-값 환경변수)',
        label: '단일 키-값 설정',
        category: '설정 주입',
        required: true,
        what: '문자열 형태의 키-값 쌍을 저장하며, envFrom으로 컨테이너 환경변수에 한 번에 주입할 수 있습니다.',
        why: '모든 값은 문자열이어야 합니다(숫자 8080도 따옴표로 감싸 문자열로 표기).',
        pitfall: '숫자를 따옴표 없이 쓰거나 잘못된 포트를 넣으면 컨테이너 시작 시 파싱 오류로 CrashLoopBackOff가 납니다.',
      },
      {
        id: 'cfg-multiline',
        startLine: 10,
        endLine: 12,
        fieldPath: 'data (블록 파일 형태)',
        label: '설정 파일 블록',
        category: '설정 주입',
        required: false,
        what: 'YAML 블록 문자열(|)을 이용해 nginx.conf나 properties 같은 전체 설정 파일도 넣을 수 있습니다.',
        why: 'volumeMounts로 연결하면 컨테이너 내부 경로에 파일로 자동 생성됩니다.',
      },
    ],
  },
  {
    id: 'hpa',
    kind: 'HPA',
    koreanTitle: '부하 기반 자동 수평 확장기',
    apiVersion: 'autoscaling/v2',
    layer: 'config',
    accent: '#e8a838',
    tagline: 'CPU·메모리·커스텀 메트릭을 주기적으로 측정해 목표 임계치에 맞게 Deployment 레플리카 수를 자동 증감시키는 컨트롤러',
    whyItExists:
      '새벽에는 최소 파드만 띄워 비용을 아끼고, 트래픽 스파이크가 올 때는 사람 개입 없이 수십 초 내에 파드를 늘려 장애를 막습니다.',
    withoutIt:
      '평상시에도 최대 피크 기준으로 파드를 과다 띄워두거나, 갑작스런 부하 때 수동으로 scale 해야 합니다.',
    keyTakeaway:
      'HPA는 Pod를 직접 만들지 않고 scaleTargetRef로 지정한 Deployment의 spec.replicas 숫자만 조절합니다.',
    controls: ['Deployment.spec.replicas 조절'],
    controlledBy: ['Metrics Server (15초 주기 메트릭 수집)'],
    relatedScenarioId: 'hpa-autoscale',
    relatedScenarioLabel: '6. HPA 트래픽 급증 오토스케일링',
    nestingLayers: [
      {
        label: 'HPA (autoscaling/v2)',
        sublabel: '15초 주기 목표 메트릭 계산 루프',
        accent: '#e8a838',
        annotationId: 'hpa-target',
      },
      {
        label: 'minReplicas ~ maxReplicas',
        sublabel: '최소 가용성 보장 & 비용 폭주 방지 상한',
        accent: '#2ec28b',
        annotationId: 'hpa-bounds',
      },
      {
        label: 'behavior.scaleDown',
        sublabel: '안정화 윈도우 (플래핑 방지)',
        accent: '#49b3f2',
        annotationId: 'hpa-behavior',
      },
    ],
    wiring: [
      {
        fromField: 'spec.scaleTargetRef (Deployment/demo-web)',
        toTarget: 'Deployment (demo-web)',
        mechanism: 'replicas 수치 자동 업데이트',
        accent: '#e8a838',
      },
      {
        fromField: 'metrics[].resource.cpu (60%)',
        toTarget: 'Pod resources.requests.cpu',
        mechanism: '현재 사용량 / requests 비율 계산',
        accent: '#49b3f2',
      },
    ],
    yaml: `apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: demo-web-hpa
  namespace: demo-prod
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: demo-web
  minReplicas: 2
  maxReplicas: 6
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 60
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300`,
    annotations: [
      {
        id: 'hpa-target',
        startLine: 6,
        endLine: 10,
        fieldPath: 'spec.scaleTargetRef',
        label: '스케일 대상 지정',
        category: '연결 고리',
        required: true,
        what: '레플리카 수를 조절할 대상 워크로드(apps/v1 Deployment demo-web)를 가리킵니다.',
        why: 'HPA는 Pod를 직접 생성하지 않고 상위 Deployment/ReplicaSet의 replicas만 변경해 롤아웃 정책과 조화롭게 동작합니다.',
      },
      {
        id: 'hpa-bounds',
        startLine: 11,
        endLine: 12,
        fieldPath: 'spec.minReplicas / maxReplicas',
        label: '최소 · 최대 안전 범위',
        category: '스케일링',
        required: true,
        what: '트래픽이 0이어도 최소 2개는 유지하고, 부하가 폭주해도 6개를 넘지 않도록 제한합니다.',
        why: '고가용성 최소선(min=2)과 클러스터 노드 자원 고갈 방어선(max=6)을 동시에 확보합니다.',
      },
      {
        id: 'hpa-metrics',
        startLine: 13,
        endLine: 19,
        fieldPath: 'spec.metrics',
        label: '확장 기준 메트릭 (CPU 60%)',
        category: '스케일링',
        required: true,
        what: 'Pod들의 평균 CPU 사용률이 requests 대비 60%를 넘으면 비례해 Pod를 추가합니다.',
        why: '예: requests 100m 기준 실제 사용량이 86m(86%)이면 2 * (86/60) ≈ 3~4개로 자동 확장합니다.',
        pitfall: 'Pod 스펙에 resources.requests.cpu가 없으면 Utilization 백분율을 계산할 수 없어 동작하지 않습니다.',
      },
      {
        id: 'hpa-behavior',
        startLine: 20,
        endLine: 22,
        fieldPath: 'spec.behavior.scaleDown',
        label: '축소 안정화 윈도우',
        category: '안정성',
        required: false,
        what: '트래픽이 줄어든 뒤에도 300초(5분) 동안은 성급히 Pod를 줄이지 않고 추이를 지켜봅니다.',
        why: '부하가 들쑥날쑥할 때 Pod를 켰다 껐다 반복하는 플래핑(Thrashing)을 막아줍니다.',
      },
    ],
  },
  {
    id: 'argocd',
    kind: 'Application',
    koreanTitle: 'Argo CD GitOps 동기화 선언',
    apiVersion: 'argoproj.io/v1alpha1',
    layer: 'gitops',
    accent: '#49b3f2',
    tagline: 'Git 저장소의 특정 경로(Kustomize/Helm)를 클러스터의 특정 네임스페이스와 지속적으로 일치시키는 GitOps 제어 루프',
    whyItExists:
      '사람이 로컬에서 kubectl apply를 치는 방식은 감사 이력이 남지 않고 환경마다 드리프트가 생깁니다. Argo CD는 Git을 유일한 진실 원천(Single Source of Truth)으로 삼아 자동 동기화·자동 원복합니다.',
    withoutIt:
      '누군가 터미널에서 수동으로 kubectl scale을 쳐도 아무도 모른 채 프로덕션과 Git 설정이 영구적으로 어긋납니다.',
    keyTakeaway:
      'automated.prune(삭제된 파일 정리)과 automated.selfHeal(수동 변경 자동 원복)이 실무 GitOps 자동화의 양대 축입니다.',
    controls: ['Ingress', 'Service', 'Deployment', 'ConfigMap 전체 동기화'],
    controlledBy: ['Git Repository (HEAD / Branch)'],
    relatedScenarioId: 'drift-recovery',
    relatedScenarioLabel: '3. 수동 변경 Drift 감지 & 자동 원복',
    nestingLayers: [
      {
        label: 'Argo CD Application (argocd ns)',
        sublabel: 'Git 상태 vs Live 클러스터 Diff 엔진',
        accent: '#49b3f2',
        annotationId: 'argo-source',
      },
      {
        label: 'spec.destination',
        sublabel: '반영할 타깃 클러스터 · 네임스페이스',
        accent: '#2ec28b',
        annotationId: 'argo-dest',
      },
      {
        label: 'syncPolicy.automated',
        sublabel: 'prune (잉여 삭제) + selfHeal (드리프트 원복)',
        accent: '#e8a838',
        annotationId: 'argo-policy',
      },
    ],
    wiring: [
      {
        fromField: 'spec.source (repoURL + path)',
        toTarget: 'Git Repository (overlays/prod)',
        mechanism: 'Kustomize/Helm 렌더링 & HEAD 폴링',
        accent: '#49b3f2',
      },
      {
        fromField: 'spec.destination (namespace: demo-prod)',
        toTarget: 'Target K8s Namespace',
        mechanism: '선언된 모든 매니페스트 일괄 Apply',
        accent: '#2ec28b',
      },
    ],
    yaml: `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: demo-prod
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/pathas-dev/k8s-gitops-visualizer.git
    targetRevision: HEAD
    path: lab/gitops/overlays/prod
  destination:
    server: https://kubernetes.default.svc
    namespace: demo-prod
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true`,
    annotations: [
      {
        id: 'argo-meta',
        startLine: 1,
        endLine: 5,
        fieldPath: 'metadata.namespace: argocd',
        label: 'Argo CD 컨트롤 플레인 소속',
        category: '식별',
        required: true,
        what: 'Application CRD 객체는 대상 앱 네임스페이스가 아니라 Argo CD가 설치된 argocd 네임스페이스에 생성합니다.',
        why: 'Argo CD 컨트롤러가 argocd 네임스페이스 내 Application 목록을 감시하기 때문입니다.',
      },
      {
        id: 'argo-source',
        startLine: 8,
        endLine: 11,
        fieldPath: 'spec.source',
        label: 'Git 원천 경로 (Kustomize)',
        category: '연결 고리',
        required: true,
        what: '어떤 Git 저장소의 브랜치(targetRevision)와 폴더(path)를 읽어 YAML을 생성할지 지정합니다.',
        why: '폴더 안에 kustomization.yaml이 있으면 Argo CD가 자동으로 kustomize build를 실행해 최종 YAML을 뽑아냅니다.',
      },
      {
        id: 'argo-dest',
        startLine: 12,
        endLine: 14,
        fieldPath: 'spec.destination',
        label: '배포 대상 클러스터·네임스페이스',
        category: '연결 고리',
        required: true,
        what: '렌더링한 리소스들을 실제 어느 클러스터의 어느 네임스페이스(demo-prod)에 반영할지 정합니다.',
        why: 'https://kubernetes.default.svc 는 Argo CD 자신이 떠 있는 동일 클러스터를 가리키는 표준 주소입니다.',
      },
      {
        id: 'argo-policy',
        startLine: 15,
        endLine: 20,
        fieldPath: 'spec.syncPolicy.automated',
        label: '자동 동기화 · Prune · Self-Heal',
        category: 'GitOps 정책',
        required: false,
        what: 'Git 변경 시 자동 반영하고(automated), Git에서 지운 리소스는 삭제하며(prune), 수동 kubectl 조작은 되돌립니다(selfHeal).',
        why: 'selfHeal: true 덕분에 누군가 수동으로 replicas를 바꿔도 Git 선언 상태로 자동 복구됩니다.',
        pitfall: 'HPA와 함께 쓸 때는 HPA가 바꾼 replicas를 selfHeal이 되돌리지 않도록 ignoreDifferences를 설정하거나 Git에서 replicas를 뺍니다.',
      },
    ],
  },
]
