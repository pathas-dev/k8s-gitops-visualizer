import type { ResourceKind } from '../types/topology'
import { LAB_KUBECTL, LAB_LOCAL_GIT_IN_CLUSTER, LAB_PROD } from './localLab.ts'
import {
  WEB_DB_CLAIM,
  WEB_DB_SECRET,
  WEB_DB_STATEFULSET,
  WEB_SERVICE_SCENARIO_ID,
} from './webServiceScenario.ts'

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

export const INFRASTRUCTURE_CHECKS = [
  {
    title: 'PVC가 Pending일 때',
    detail: 'StorageClass의 프로비저너와 volumeBindingMode를 확인하세요. Immediate는 요청 직후 바인딩을 시작합니다. WaitForFirstConsumer는 Pod의 배치 조건을 함께 고려합니다. PV의 용량·접근 모드가 클레임과 맞는지 PVC 이벤트로 좁힐 수 있습니다.',
    prerequisite: '웹 서비스 구축 예제를 배포해 demo-prod에 db-data PVC가 있어야 합니다.',
    command: `${LAB_KUBECTL} get storageclass,pv\n${LAB_PROD} describe pvc/db-data`,
    source: 'https://kubernetes.io/docs/concepts/storage/storage-classes/',
  },
  {
    title: 'Pod가 배치되기 전과 트래픽을 받기 전',
    detail: '스케줄러는 CPU·메모리 requests와 배치 조건을 만족하는 노드를 고릅니다. FailedScheduling 이벤트는 이 단계의 문제입니다. 노드에 배치된 뒤 readiness가 실패하면 Running 상태로 남아 있어도 EndpointSlice에서 Ready가 false가 될 수 있습니다.',
    prerequisite: '로컬 기본 웹앱을 배포한 뒤 Pod의 Events와 Ready 조건을 확인하세요.',
    command: `${LAB_PROD} describe pods -l app=demo-web`,
    source: 'https://kubernetes.io/docs/concepts/workloads/pods/probes/',
  },
  {
    title: 'Argo CD의 Sync와 Health',
    detail: 'Sync는 Git의 선언과 클러스터 리소스가 일치하는지 보여줍니다. Health는 실제 리소스의 상태를 평가합니다. 같은 YAML을 적용했어도 DB 장애로 Synced + Degraded가 될 수 있고, 정상적으로 트래픽을 받으면서 Git과 달라 OutOfSync + Healthy일 수도 있습니다.',
    prerequisite: '로컬 실습에서 Argo CD Application까지 등록한 뒤 실행하세요.',
    command: `${LAB_KUBECTL} -n argocd get applications.argoproj.io -o custom-columns='NAME:.metadata.name,SYNC:.status.sync.status,HEALTH:.status.health.status'`,
    source: 'https://argo-cd.readthedocs.io/en/latest/operator-manual/health/',
  },
  {
    title: 'NetworkPolicy와 DB 연결',
    detail: '소스 Pod와 대상 Pod의 라벨, 네임스페이스 선택자, TCP 포트를 확인하세요. 예를 들어 DB에 app=backend Pod만 TCP 5432로 접근하게 할 수 있습니다. 정책을 실제로 적용하려면 이를 지원하는 네트워크 플러그인이 필요합니다.',
    prerequisite: '기본 웹앱에는 NetworkPolicy가 없어 목록이 비어 있습니다.',
    command: `${LAB_PROD} get networkpolicy`,
    source: 'https://kubernetes.io/docs/concepts/services-networking/network-policies/',
  },
  {
    title: 'HTTPRoute가 어느 Gateway에 붙었는지 확인',
    detail: 'HTTPRoute의 parentRefs에서 Gateway와 리스너를 확인하세요. status.parents의 Accepted는 Route 연결 여부, ResolvedRefs는 백엔드 등 참조 대상의 유효성을 알려줍니다.',
    prerequisite: 'Gateway API와 이를 구현하는 컨트롤러를 설치하고 Gateway 및 HTTPRoute를 생성한 뒤 실행하세요.',
    command: `${LAB_PROD} get gateway,httproute -o yaml`,
    source: 'https://gateway-api.sigs.k8s.io/reference/api-types/httproute/',
  },
]

export const UNIVERSAL_SECTIONS: UniversalSection[] = [
  {
    key: 'apiVersion',
    role: 'API 스키마 그룹',
    description: '어떤 API 그룹·버전으로 이 리소스를 해석할지 K8s API 서버에 알립니다 (예: v1, apps/v1).',
    accent: '#7ca4cc',
  },
  {
    key: 'kind',
    role: '리소스 타입 선언',
    description: '만들고자 하는 쿠버네티스 오브젝트의 정확한 종류입니다 (Pod, Deployment, Service 등).',
    accent: '#6ca88e',
  },
  {
    key: 'metadata',
    role: '이름 · 네임스페이스 · 라벨',
    description: '리소스를 고유하게 식별하고, labels로 Service/ReplicaSet 같은 다른 리소스와 연결되는 주소표입니다.',
    accent: '#b3a188',
  },
  {
    key: 'spec',
    role: '목표 상태 (Desired State)',
    description: '우리가 원하는 최종 상태를 선언하는 본문입니다. 컨트롤러는 실제 클러스터를 이 spec과 일치시킵니다.',
    accent: '#c89f5d',
  },
  {
    key: 'status (자동)',
    role: '현재 실제 상태 (Read-Only)',
    description: '보통 매니페스트에 작성하지 않습니다. Kubernetes 구성 요소가 관찰한 상태와 조건을 기록합니다. ConfigMap처럼 spec 없이 data로 선언하는 리소스도 있습니다.',
    accent: '#adb5c2',
  },
]

export const MANIFEST_GUIDE_ITEMS: ManifestGuideItem[] = [
  {
    id: 'pod',
    kind: 'Pod',
    koreanTitle: '최소 실행 단위 (컨테이너 래퍼)',
    apiVersion: 'v1',
    layer: 'workload',
    accent: '#6ca88e',
    tagline: '하나 이상의 컨테이너가 IP와 포트 공간을 공유하고 필요에 따라 같은 볼륨을 마운트하는 최소 스케줄링 단위',
    whyItExists:
      '스케줄러가 Pod를 노드에 배치합니다. 해당 노드에서 kubelet이 컨테이너와 프로브를 관리하고, 네트워크 플러그인이 Pod 네트워크를 구성합니다.',
    withoutIt:
      '노드 장애가 나거나 IP가 바뀔 때 컨테이너 간 사이드카 공유나 헬스체크 기반 트래픽 격리를 표준화할 수 없습니다.',
    keyTakeaway:
      '교체가 필요한 앱은 Deployment나 StatefulSet의 spec.template에 Pod를 정의합니다. 단독 Pod를 삭제하면 워크로드 컨트롤러가 대신 만들어 주지 않습니다.',
    controls: ['Container Runtime (web:80)'],
    controlledBy: ['ReplicaSet 또는 StatefulSet 등 소유 컨트롤러'],
    relatedScenarioId: 'pod-self-heal',
    nestingLayers: [
      {
        label: 'Pod (v1)',
        sublabel: '고유 Pod IP · 노드 배치 단위',
        accent: '#6ca88e',
        annotationId: 'pod-meta',
      },
      {
        label: 'spec.containers[]',
        sublabel: '실행할 이미지 · 포트 · 리소스 한도',
        accent: '#7ca4cc',
        annotationId: 'pod-containers',
      },
      {
        label: 'readinessProbe',
        sublabel: '트래픽 유입 허용 기준 (/health)',
        accent: '#b3a188',
        annotationId: 'pod-probe',
      },
    ],
    wiring: [
      {
        fromField: 'metadata.labels (app: demo-web)',
        toTarget: 'Service & ReplicaSet',
        mechanism: 'Service의 백엔드 선택과 ReplicaSet의 관리 대상 확인에 사용',
        accent: '#6ca88e',
      },
      {
        fromField: 'readinessProbe (/health:80)',
        toTarget: 'Service EndpointSlice',
        mechanism: 'Pod 준비 상태가 트래픽 대상에 반영됨',
        accent: '#7ca4cc',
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
      image: traefik/whoami:v1.10
      ports:
        - containerPort: 80
      resources:
        requests:
          cpu: 20m
          memory: 16Mi
        limits:
          memory: 64Mi
      readinessProbe:
        httpGet:
          path: /health
          port: 80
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
        required: false,
        what: 'Pod 이름, 속한 네임스페이스, 그리고 검색용 키-값 쌍인 labels를 부여합니다.',
        why: 'Service는 라벨로 백엔드를 선택합니다. ReplicaSet은 선택자와 소유 참조를 사용하며, 라벨이 일치하고 다른 컨트롤러가 소유하지 않은 Pod를 인수할 수 있습니다.',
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
        why: 'containerPort를 선언해도 앱이 그 포트를 열지는 않습니다. 포트에 이름을 붙이면 Service의 targetPort나 HTTP 프로브의 port에서 그 이름을 참조할 수 있습니다.',
        pitfall: '버전 태그도 레지스트리 설정에 따라 바뀔 수 있습니다. 같은 이미지를 다시 배포하려면 sha256 다이제스트로 고정하세요.',
      },
      {
        id: 'pod-resources',
        startLine: 14,
        endLine: 19,
        fieldPath: 'spec.containers[].resources',
        label: 'CPU/메모리 할당량',
        category: '안정성',
        required: false,
        what: 'requests는 스케줄링에 필요한 자원량입니다. CPU limit은 사용량을 제한하고, 메모리 limit을 넘으면 컨테이너가 OOM 종료될 수 있습니다.',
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
        what: 'kubelet이 /health의 HTTP 응답을 확인합니다. periodSeconds는 검사 간격의 기준이며, HTTP 200~399는 성공입니다.',
        why: '프로브가 연속 실패 기준에 도달하면 Pod가 NotReady가 되고 보통 Service 트래픽 대상에서 빠집니다. readiness 실패 자체는 컨테이너를 재시작하지 않습니다.',
      },
    ],
  },
  {
    id: 'replicaset',
    kind: 'ReplicaSet',
    koreanTitle: '개수 유지 & 자가치유 컨트롤러',
    apiVersion: 'apps/v1',
    layer: 'workload',
    accent: '#b3a188',
    tagline: '활성 Pod 복제본 수를 감시하고 과부족을 조정하는 컨트롤러',
    whyItExists:
      'ReplicaSet은 관리 중인 활성 Pod 수가 replicas보다 적으면 새 Pod를 만듭니다. 컨테이너 재시작은 kubelet과 Pod의 restartPolicy가 담당합니다.',
    withoutIt:
      '단독 Pod를 삭제하거나 노드를 잃으면 해당 Pod를 새로 만들어 줄 워크로드 컨트롤러가 없습니다.',
    keyTakeaway:
      'Deployment가 Pod 템플릿에 대응하는 ReplicaSet을 만들거나 재사용합니다. 복제본 수만 바꾸면 기존 ReplicaSet을 조정합니다.',
    controls: ['Pod (복제본 생성/삭제)'],
    controlledBy: ['Deployment (ownerReferences)'],
    relatedScenarioId: 'pod-self-heal',
    nestingLayers: [
      {
        label: 'ReplicaSet (apps/v1)',
        sublabel: '목표 replicas: 2 감시 루프',
        accent: '#b3a188',
        annotationId: 'rs-replicas',
      },
      {
        label: 'spec.selector.matchLabels',
        sublabel: '관리 대상 Pod 검색 조건',
        accent: '#7ca4cc',
        annotationId: 'rs-selector',
      },
      {
        label: 'spec.template',
        sublabel: '부족할 때 찍어낼 Pod 설계도',
        accent: '#6ca88e',
        annotationId: 'rs-template',
      },
    ],
    wiring: [
      {
        fromField: 'metadata.ownerReferences',
        toTarget: 'Deployment (demo-web)',
        mechanism: '상위 소유자 연결 (GC 자동 정리)',
        accent: '#b3a188',
      },
      {
        fromField: 'spec.selector.matchLabels',
        toTarget: 'spec.template.metadata.labels',
        mechanism: '반드시 일치해야 새 Pod를 인식',
        accent: '#7ca4cc',
      },
    ],
    yaml: `apiVersion: apps/v1
kind: ReplicaSet
metadata:
  name: demo-web-7f9c8b4d
  namespace: demo-prod
  ownerReferences:
    - apiVersion: apps/v1
      kind: Deployment
      name: demo-web
      uid: 01234567-89ab-cdef-0123-456789abcdef
      controller: true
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
          image: traefik/whoami:v1.10`,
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
        endLine: 11,
        fieldPath: 'metadata.ownerReferences',
        label: '소유자 참조 (OwnerRef)',
        category: '연결 고리',
        required: false,
        what: 'Deployment가 생성한 ReplicaSet의 관찰 예시입니다. 실제 소유자를 참조할 때는 그 객체의 UID가 필요합니다.',
        why: 'Deployment를 삭제하면 K8s 가비지 컬렉터가 하위 ReplicaSet과 Pod까지 연쇄 정리할 수 있게 합니다.',
      },
      {
        id: 'rs-replicas',
        startLine: 12,
        endLine: 13,
        fieldPath: 'spec.replicas',
        label: '목표 복제본 수',
        category: '스케일링',
        required: false,
        what: '동시에 실행 상태로 유지해야 하는 Pod 개수를 지정합니다.',
        why: '컨트롤러는 활성 Pod 수를 맞춥니다. 아직 Ready가 아닌 Pod도 활성 복제본에 포함됩니다.',
      },
      {
        id: 'rs-selector',
        startLine: 14,
        endLine: 16,
        fieldPath: 'spec.selector.matchLabels',
        label: '관리 대상 셀렉터',
        category: '연결 고리',
        required: true,
        what: 'ReplicaSet이 자신의 소속으로 집계할 Pod 라벨 필터입니다.',
        why: '템플릿과 독립적으로 클러스터 내 해당 라벨의 Pod 수를 세어 과부족을 판단합니다.',
        pitfall: '같은 네임스페이스에서 선택자를 겹치지 않게 설계하세요. ReplicaSet은 라벨이 일치하고 다른 컨트롤러가 소유하지 않은 Pod를 인수할 수 있습니다.',
      },
      {
        id: 'rs-template',
        startLine: 17,
        endLine: 24,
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
    accent: '#b3a188',
    tagline: 'Pod 템플릿 버전별 ReplicaSet을 관리하고, 롤링 업데이트와 이전 리비전 복원을 지원하는 워크로드',
    whyItExists:
      'ReplicaSet은 "개수"만 맞출 뿐 이미지 버전을 점진적으로 바꾸는 기능은 없습니다. Deployment가 구버전 ReplicaSet과 신버전 ReplicaSet 사이를 교차 스케일링해 가용성 조건에 따라 순차 업데이트합니다.',
    withoutIt:
      'v1.4.2에서 v1.5.0으로 올릴 때 기존 Pod를 한꺼번에 끄거나 수동으로 새 ReplicaSet을 만들어 트래픽을 옮겨야 합니다.',
    keyTakeaway:
      '실무에서 무상태(Stateless) 웹 서비스는 거의 항상 Deployment로 작성합니다. maxUnavailable: 0과 정확한 readinessProbe는 가용성 유지에 도움이 됩니다. 실제 연결 종료 동작과 남은 용량도 검증해야 합니다.',
    controls: ['ReplicaSet (구버전/신버전 조율)', 'Pod Template'],
    controlledBy: ['Argo CD Application', 'HPA (scaleTargetRef)'],
    relatedScenarioId: 'rolling-update-rollback',
    nestingLayers: [
      {
        label: 'Deployment (demo-web)',
        sublabel: '롤링 전략 (maxSurge: 1) · 리비전 이력',
        accent: '#b3a188',
        annotationId: 'dep-strategy',
      },
      {
        label: '자동 관리되는 ReplicaSet',
        sublabel: 'Deployment를 소유자로 참조하는 버전별 RS',
        accent: '#7ca4cc',
        annotationId: 'dep-selector',
      },
      {
        label: 'spec.template (Pod Blueprint)',
        sublabel: '이미지 버전(v1.10) · envFrom ConfigMap',
        accent: '#6ca88e',
        annotationId: 'dep-template',
      },
    ],
    wiring: [
      {
        fromField: 'spec.selector.matchLabels',
        toTarget: 'ReplicaSet & Pod labels',
        mechanism: '소속 후보를 찾는 공통 라벨 · 소유자는 ownerReferences에 기록',
        accent: '#b3a188',
      },
      {
        fromField: 'envFrom.configMapRef.name',
        toTarget: 'ConfigMap (demo-web-config)',
        mechanism: '환경 변수 일괄 주입',
        accent: '#7ca4cc',
      },
      {
        fromField: 'metadata.name (demo-web)',
        toTarget: 'HPA scaleTargetRef',
        mechanism: 'HPA가 replicas를 동적 조절',
        accent: '#c89f5d',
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
          image: traefik/whoami:v1.10
          envFrom:
            - configMapRef:
                name: demo-web-config
          readinessProbe:
            httpGet:
              path: /health
              port: 80`,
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
        why: 'HPA의 scaleTargetRef는 같은 네임스페이스의 API 버전·종류·이름으로 대상을 찾습니다.',
      },
      {
        id: 'dep-replicas',
        startLine: 6,
        endLine: 8,
        fieldPath: 'spec.replicas / revisionHistoryLimit',
        label: '레플리카 & 롤백 이력',
        category: '스케일링',
        required: false,
        what: '원하는 Pod 개수(2)와 롤백용으로 보관할 이전 ReplicaSet 이력 수(5)를 지정합니다.',
        why: 'HPA가 replicas를 관리한다면 Git에서 replicas 선언을 생략하는 패턴을 사용합니다. Argo CD에서 이 필드를 비교와 동기화 양쪽에서 무시하려면 ignoreDifferences와 RespectIgnoreDifferences=true를 함께 설정합니다.',
      },
      {
        id: 'dep-strategy',
        startLine: 9,
        endLine: 13,
        fieldPath: 'spec.strategy.rollingUpdate',
        label: '롤링 업데이트 가용성 설정',
        category: '배포 전략',
        required: false,
        what: '롤아웃 중 목표 수보다 복제본을 최대 1개 더 만들고(maxSurge: 1), 목표 가용 복제본 수를 유지하도록 교체합니다(maxUnavailable: 0).',
        why: '새 Pod가 가용해질 때까지 롤링 전략은 목표 가용 복제본 수를 유지합니다. 진행 기한을 넘기면 Deployment가 실패 조건을 기록하며, 롤백은 별도로 수행합니다.',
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
        endLine: 31,
        fieldPath: 'spec.template',
        label: 'Pod 템플릿 & 설정 주입',
        category: '설정 주입',
        required: true,
        what: 'Pod 라벨, 컨테이너 이미지 태그, 그리고 demo-web-config ConfigMap의 envFrom 참조를 담습니다.',
        why: 'Pod 템플릿의 실제 값이 바뀌면 새 리비전으로 롤아웃합니다. 공백이나 주석만 바꾸거나 replicas만 조정하는 경우에는 새 리비전을 만들지 않습니다.',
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
    accent: '#6ca88e',
    tagline: '수시로 생성·삭제되며 IP가 바뀌는 Pod들 앞에 고정 DNS 이름과 가상 IP(ClusterIP)를 세워주는 내부 로드밸런서',
    whyItExists:
      'Pod는 자가치유나 오토스케일될 때마다 IP가 바뀝니다. Service는 변하지 않는 단일 엔드포인트(demo-web-svc)와 라벨 기반 자동 로드밸런싱을 제공합니다.',
    withoutIt:
      '호출하는 쪽에서 바뀌는 Pod 주소를 직접 찾고 관리해야 합니다.',
    keyTakeaway:
      'selector가 있는 Service에 대해 컨트롤 플레인이 일치하는 Pod와 준비 상태를 EndpointSlice에 기록합니다. 일반적으로 Ready 엔드포인트가 트래픽을 받습니다.',
    controls: ['EndpointSlice로 백엔드 발견', 'Ready Pod 트래픽 분산'],
    controlledBy: [],
    relatedScenarioId: 'canary-release',
    nestingLayers: [
      {
        label: 'Service VIP (ClusterIP)',
        sublabel: '고정 클러스터 내부 IP & DNS (demo-web-svc)',
        accent: '#6ca88e',
        annotationId: 'svc-type',
      },
      {
        label: 'spec.selector (app: demo-web)',
        sublabel: '같은 네임스페이스의 Pod 라벨을 선택',
        accent: '#7ca4cc',
        annotationId: 'svc-selector',
      },
      {
        label: 'spec.ports (80 -> 80)',
        sublabel: 'Service 포트와 앱 리슨 포트 연결',
        accent: '#b3a188',
        annotationId: 'svc-ports',
      },
    ],
    wiring: [
      {
        fromField: 'spec.selector (app: demo-web)',
        toTarget: 'Pod metadata.labels',
        mechanism: '라벨이 일치하면 EndpointSlice에 주소와 준비 상태 기록',
        accent: '#6ca88e',
      },
      {
        fromField: 'metadata.name + ports[].port',
        toTarget: 'Ingress backend.service',
        mechanism: 'L7 라우팅의 목적지 서비스',
        accent: '#7ca4cc',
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
      targetPort: 80`,
    annotations: [
      {
        id: 'svc-meta',
        startLine: 1,
        endLine: 5,
        fieldPath: 'apiVersion / kind / metadata',
        label: '고정 DNS 주소 등록',
        category: '식별',
        required: true,
        what: '클러스터 내부 DNS의 Service 이름을 정합니다. 기본 클러스터 도메인에서는 demo-web-svc.demo-prod.svc.cluster.local입니다.',
        why: '내부 앱은 Service의 DNS 이름으로 접속하고, Ingress 규칙은 Service 리소스의 이름을 참조합니다.',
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
        why: '이 예제에서는 외부 HTTP 진입을 Ingress 컨트롤러가 담당합니다. Service는 NodePort, LoadBalancer 등 다른 노출 방식도 지원합니다.',
      },
      {
        id: 'svc-selector',
        startLine: 8,
        endLine: 9,
        fieldPath: 'spec.selector',
        label: '백엔드 Pod 셀렉터',
        category: '연결 고리',
        required: false,
        what: '같은 네임스페이스에서 app: demo-web 라벨과 일치하는 Pod를 후보로 선택합니다.',
        why: 'EndpointSlice 컨트롤러가 Pod 변경을 반영하고, kube-proxy 또는 해당 데이터 플레인이 이를 사용해 라우팅을 갱신합니다. 반영 시간은 환경에 따라 다릅니다.',
        pitfall: '라벨이 맞지 않아도 Service는 생성됩니다. 연결할 백엔드가 없을 때 HTTP 상태 코드나 연결 오류는 호출 경로와 컨트롤러에 따라 달라집니다.',
      },
      {
        id: 'svc-ports',
        startLine: 10,
        endLine: 13,
        fieldPath: 'spec.ports',
        label: '포트 매핑 (80 → 80)',
        category: '연결 고리',
        required: true,
        what: '클라이언트가 호출하는 Service 포트(80)를 실제 Pod 컨테이너가 리슨 중인 포트(80)로 전달합니다.',
        why: '컨테이너 내부 포트가 앱마다 달라도 호출 측(Ingress 등)은 표준 80 포트로 통일할 수 있습니다.',
      },
    ],
  },
  {
    id: 'endpointslice',
    kind: 'EndpointSlice',
    koreanTitle: 'Service가 발견한 백엔드 목록',
    apiVersion: 'discovery.k8s.io/v1',
    layer: 'network',
    accent: '#6ca88e',
    tagline: 'Service에 연결된 백엔드의 주소, 포트, 준비 상태를 기록합니다.',
    whyItExists: '선택자와 일치하는 Pod가 바뀌면 EndpointSlice 컨트롤러가 주소 목록과 조건을 갱신합니다. Service 데이터 플레인과 Ingress 컨트롤러 등이 이를 보고 백엔드를 찾습니다.',
    withoutIt: 'Service가 관리할 백엔드 주소와 준비 상태를 보고할 공통 목록이 필요합니다. 주소 유형이나 포트 조합에 따라 하나의 Service에 여러 EndpointSlice가 생길 수 있습니다.',
    keyTakeaway: 'ready는 보통 serving이면서 종료 중이 아님을 뜻합니다. publishNotReadyAddresses를 켠 Service는 준비되지 않은 주소도 ready로 게시합니다. 웹 서비스 구축 시나리오에서 DB 교체 중 backend-slice와 GET /api/items 결과를 확인하세요.',
    controls: ['Service 소비자가 선택할 백엔드 주소와 상태'],
    controlledBy: ['EndpointSlice 컨트롤러'],
    relatedScenarioId: WEB_SERVICE_SCENARIO_ID,
    nestingLayers: [
      { label: 'metadata.labels', sublabel: '소속 Service', accent: '#6ca88e', annotationId: 'slice-service' },
      { label: 'endpoints[].conditions', sublabel: 'Ready · Serving · Terminating', accent: '#7ca4cc', annotationId: 'slice-status' },
    ],
    wiring: [
      { fromField: 'metadata.labels.kubernetes.io/service-name', toTarget: 'Service backend', mechanism: 'Service와 EndpointSlice 연결', accent: '#6ca88e' },
      { fromField: 'endpoints[].targetRef', toTarget: 'backend Pod', mechanism: '백엔드 주소와 조건 추적', accent: '#7ca4cc' },
    ],
    yaml: `apiVersion: discovery.k8s.io/v1
kind: EndpointSlice
metadata:
  name: backend-slice
  namespace: demo-prod
  labels:
    kubernetes.io/service-name: backend
addressType: IPv4
ports:
  - name: ""
    port: 3000
    protocol: TCP
endpoints:
  - addresses: ["192.0.2.10"]
    targetRef:
      kind: Pod
      name: backend-example
      namespace: demo-prod
    conditions:
      ready: false
      serving: false
      terminating: false`,
    annotations: [
      { id: 'slice-service', startLine: 3, endLine: 7, fieldPath: 'metadata.labels.kubernetes.io/service-name', label: 'Service 이름', category: '연결 고리', required: true, what: 'backend Service에 속한 EndpointSlice라는 표시입니다.', why: '같은 Service에 속한 여러 Slice를 이 라벨로 찾을 수 있습니다.' },
      { id: 'slice-address', startLine: 8, endLine: 18, fieldPath: 'addressType / ports / endpoints', label: '백엔드 주소와 포트', category: '연결 고리', required: true, what: '예시 IP 192.0.2.10과 백엔드 포트 3000을 기록합니다.', why: '실제 스냅샷에는 Kubernetes가 관찰한 주소와 대상 참조가 담깁니다.' },
      { id: 'slice-status', startLine: 19, endLine: 22, fieldPath: 'endpoints[].conditions', label: '트래픽 대상 상태', category: '안정성', required: false, what: 'Ready와 Serving이 false이며 Pod는 종료 중 상태가 아닙니다.', why: 'DB 연결을 잃은 백엔드처럼 프로세스는 살아 있지만 요청을 받을 준비가 안 된 상황을 확인할 수 있습니다.' },
    ],
  },
  {
    id: 'ingress',
    kind: 'Ingress',
    koreanTitle: '외부 HTTP/HTTPS 도메인 라우터',
    apiVersion: 'networking.k8s.io/v1',
    layer: 'network',
    accent: '#6ca88e',
    tagline: '클러스터 밖에서 들어오는 HTTP(S) 요청을 도메인(host)과 경로(path)별로 알맞은 내부 Service로 안내하는 L7 관문',
    whyItExists:
      'Ingress 리소스(YAML)는 라우팅 규칙표이고, 실제 트래픽을 받아 분배하는 실행 프로그램이 Ingress Controller(k3d의 Traefik, 또는 NGINX Ingress Controller)입니다. 서비스마다 LoadBalancer를 따로 붙이지 않고 공통 진입점 뒤에서 여러 도메인과 경로를 라우팅합니다.',
    withoutIt:
      '각 Service마다 NodePort나 별도 로드밸런서를 열어야 하고, TLS 인증서 종료나 도메인 기반 분기가 분산됩니다.',
    keyTakeaway:
      'Ingress 규칙만 작성해서는 동작하지 않으며 클러스터에 Ingress Controller가 떠 있어야 합니다. NGINX를 Ingress Controller로 쓰면 단순 라우팅용 별도 Nginx Pod는 필요 없고, 정적 파일 서빙이나 복잡한 nginx.conf 프록시를 분리할 때만 앱용 Nginx Deployment를 추가합니다. 신규 설계에는 Gateway API도 권장됩니다.',
    controls: ['HTTP L7 라우팅 → Service'],
    controlledBy: ['Ingress Controller (이 실습에서는 Traefik)'],
    relatedScenarioId: 'kustomize-preview',
    nestingLayers: [
      {
        label: 'Ingress Controller (Traefik)',
        sublabel: 'ingressClassName으로 구현체 선택',
        accent: '#7ca4cc',
        annotationId: 'ing-class',
      },
      {
        label: 'spec.rules[].host',
        sublabel: '도메인 (prod.localhost) 매칭',
        accent: '#6ca88e',
        annotationId: 'ing-host',
      },
      {
        label: 'paths[].backend.service',
        sublabel: '내부 Service (demo-web-svc:80) 연결',
        accent: '#b3a188',
        annotationId: 'ing-backend',
      },
    ],
    wiring: [
      {
        fromField: 'spec.rules[].host (prod.localhost)',
        toTarget: '외부 HTTP Host 헤더',
        mechanism: '요청 도메인별 라우팅 분기',
        accent: '#6ca88e',
      },
      {
        fromField: 'backend.service (demo-web-svc:80)',
        toTarget: 'Service (demo-web-svc)',
        mechanism: 'Service의 포트를 참조하며 실제 전달 방식은 컨트롤러에 따름',
        accent: '#7ca4cc',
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
        what: '이 예제는 Traefik의 web 엔트리포인트를 선택합니다. 동작하는 어노테이션은 컨트롤러별로 다릅니다.',
        why: '표준 Ingress에는 가중치 분할 필드가 없습니다. 가중치 라우팅은 Gateway API의 HTTPRoute 또는 컨트롤러가 제공하는 별도 기능을 사용합니다.',
      },
      {
        id: 'ing-class',
        startLine: 8,
        endLine: 9,
        fieldPath: 'spec.ingressClassName',
        label: '컨트롤러 클래스 지정',
        category: '식별',
        required: false,
        what: '이 규칙이 참조하는 IngressClass 이름을 지정합니다. traefik 클래스는 Traefik 컨트롤러가 처리합니다.',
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
        what: 'Host 헤더가 prod.localhost이고 경로가 /에 매칭되는 HTTP 요청을 선택합니다. Prefix는 경로 세그먼트 단위로 비교하며 /는 모든 경로에 매칭됩니다.',
        why: 'Kustomize 오버레이로 host만 preview.localhost로 패치하면 Preview용 호스트를 만들 수 있습니다. 네트워크 접근 격리는 NetworkPolicy 등으로 별도 설정합니다.',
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
        why: '컨트롤러가 Service를 기준으로 갱신되는 백엔드 정보를 사용하므로 Pod 수가 변해도 Ingress 규칙을 고칠 필요가 없습니다.',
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
    accent: '#b3a188',
    tagline: '환경별 설정값(포트, 로그 레벨, 기능 플래그)을 컨테이너 이미지 밖으로 분리해 키-값 쌍으로 보관하는 리소스',
    whyItExists:
      '같은 도커 이미지를 dev · preview · prod 환경에 재사용하려면 환경에 따라 바뀌는 설정만 이미지 밖에서 주입해야 합니다.',
    withoutIt:
      '로그 레벨이나 연결 포트 하나를 바꿀 때마다 매번 앱 소스코드를 고치고 컨테이너 이미지를 새로 빌드해야 합니다.',
    keyTakeaway:
      '일반 설정(포트·로그 레벨·기능 플래그)은 ConfigMap에, 비밀번호·API 키처럼 민감한 정보는 Secret에 분리합니다. 둘 다 envFrom이나 볼륨으로 Pod에 주입할 수 있습니다.',
    controls: ['Deployment envFrom / Volume 주입'],
    controlledBy: ['Argo CD / Kustomize configMapGenerator'],
    relatedScenarioId: 'config-crashloop',
    nestingLayers: [
      {
        label: 'ConfigMap (demo-web-config)',
        sublabel: '네임스페이스 범위 키-값 저장소',
        accent: '#b3a188',
        annotationId: 'cfg-meta',
      },
      {
        label: 'data (키-값 / 멀티라인 파일)',
        sublabel: '환경변수(envFrom) 또는 파일 마운트',
        accent: '#7ca4cc',
        annotationId: 'cfg-data',
      },
    ],
    wiring: [
      {
        fromField: 'metadata.name (demo-web-config)',
        toTarget: 'Deployment spec.template...envFrom',
        mechanism: 'Pod 기동 시 환경변수로 주입',
        accent: '#b3a188',
      },
      {
        fromField: 'data (WHOAMI_PORT_NUMBER 등)',
        toTarget: 'Container 프로세스 env',
        mechanism: 'OS 환경변수 또는 /etc/config 파일',
        accent: '#7ca4cc',
      },
    ],
    yaml: `apiVersion: v1
kind: ConfigMap
metadata:
  name: demo-web-config
  namespace: demo-prod
data:
  WHOAMI_PORT_NUMBER: "80"
  LOG_LEVEL: "info"
  APP_ENV: "production"
  FEATURE_FLAGS: |
    canary=false
    health_endpoint=/health`,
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
        required: false,
        what: '문자열 형태의 키-값 쌍을 저장하며, envFrom으로 컨테이너 환경변수에 한 번에 주입할 수 있습니다.',
        why: '모든 값은 문자열이어야 합니다(숫자 8080도 따옴표로 감싸 문자열로 표기).',
        pitfall: '따옴표 없는 숫자는 문자열이 아니므로 API에서 거부됩니다. 문자열이지만 앱에서 사용할 수 없는 값이면 앱 동작에 따라 종료하거나 오류를 낼 수 있습니다.',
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
        why: 'ConfigMap 볼륨으로 연결하면 키가 파일이 됩니다. 일반 볼륨은 변경이 지연 반영되며 subPath 마운트와 envFrom 환경 변수는 자동 갱신되지 않습니다.',
      },
    ],
  },
  {
    id: 'statefulset',
    kind: 'StatefulSet',
    koreanTitle: '안정적인 Pod 이름과 저장 공간',
    apiVersion: 'apps/v1',
    layer: 'workload',
    accent: '#b3a188',
    tagline: 'PostgreSQL처럼 재시작 뒤에도 이름과 저장 공간을 이어 써야 하는 워크로드를 관리합니다.',
    whyItExists: 'Pod가 교체되어도 db-0 같은 이름과 순번을 유지합니다. Headless Service와 함께 Pod별 DNS 이름을 제공합니다.',
    withoutIt: 'Deployment의 교체 Pod에는 새 이름이 붙습니다. 각 복제본에 저장 공간과 고정 네트워크 이름을 연결하려면 별도 구성이 필요합니다.',
    keyTakeaway: '이 실습의 PostgreSQL은 복제본 하나가 db-data PVC를 사용합니다. 복제본마다 별도 볼륨이 필요하면 실제 Kubernetes에서 volumeClaimTemplates를 사용합니다.',
    controls: ['Pod db-0'],
    controlledBy: ['StatefulSet 컨트롤러'],
    relatedScenarioId: WEB_SERVICE_SCENARIO_ID,
    nestingLayers: [
      { label: 'StatefulSet', sublabel: 'Pod 순번과 DNS', accent: '#b3a188', annotationId: 'sts-dns' },
      { label: 'spec.template', sublabel: '컨테이너 환경 변수와 볼륨', accent: '#7ca4cc', annotationId: 'sts-volume' },
    ],
    wiring: [
      { fromField: 'spec.serviceName', toTarget: 'Headless Service db', mechanism: 'Pod DNS 이름', accent: '#6ca88e' },
      { fromField: 'volumes[].persistentVolumeClaim.claimName', toTarget: 'PVC db-data', mechanism: '기존 볼륨 다시 마운트', accent: '#a996c1' },
    ],
    yaml: WEB_DB_STATEFULSET.yaml,
    annotations: [
      { id: 'sts-dns', startLine: 6, endLine: 11, fieldPath: 'spec.serviceName', label: 'Headless Service와 Pod 식별', category: '연결 고리', required: true, what: 'db Service를 사용하고 app=db 라벨이 붙은 Pod를 관리합니다.', why: 'db-0.db처럼 Pod 순번이 포함된 DNS 이름을 사용할 수 있습니다.' },
      { id: 'sts-secret', startLine: 22, endLine: 24, fieldPath: 'envFrom.secretRef', label: 'Secret 주입', category: '설정 주입', required: false, what: 'db-auth의 키를 PostgreSQL 컨테이너 환경 변수로 전달합니다.', why: '비밀번호를 워크로드 템플릿 바깥에서 관리할 수 있습니다.' },
      { id: 'sts-volume', startLine: 33, endLine: 42, fieldPath: 'volumeMounts / volumes', label: 'DB 데이터 디렉터리 연결', category: '연결 고리', required: false, what: 'db-data PVC의 저장 공간을 PostgreSQL 데이터 경로에 마운트합니다.', why: '교체 Pod가 같은 저장 공간을 읽을 수 있습니다.' },
    ],
  },
  {
    id: 'secret',
    kind: 'Secret',
    koreanTitle: '컨테이너 자격 증명 보관',
    apiVersion: 'v1',
    layer: 'config',
    accent: '#a996c1',
    tagline: '비밀번호, 토큰과 인증서 등을 Pod에 전달합니다.',
    whyItExists: '민감한 값을 컨테이너 이미지와 워크로드 정의에서 분리하고 RBAC로 읽기 권한을 제어할 수 있습니다.',
    withoutIt: '비밀번호를 이미지나 일반 매니페스트에 직접 넣으면 복사되거나 공유되는 범위가 넓어집니다.',
    keyTakeaway: 'Secret의 data는 암호화가 아니라 Base64 인코딩이므로 권한이 있으면 평문으로 복원됩니다. 운영 GitOps에서는 평문 Secret을 Git에 직접 커밋하지 말고 Sealed Secrets · External Secrets · SOPS 등으로 암호화·외부 연동하며, 실습에는 예시 값만 사용합니다.',
    controls: ['PostgreSQL envFrom', 'PostgREST secretKeyRef'],
    controlledBy: ['Kubernetes API 접근 권한'],
    relatedScenarioId: WEB_SERVICE_SCENARIO_ID,
    nestingLayers: [
      { label: 'Secret (Opaque)', sublabel: '같은 네임스페이스에서 참조', accent: '#a996c1', annotationId: 'secret-type' },
      { label: 'stringData', sublabel: '실습용 비밀번호 입력', accent: '#7ca4cc', annotationId: 'secret-keys' },
    ],
    wiring: [
      { fromField: 'metadata.name', toTarget: 'envFrom[].secretRef.name', mechanism: '여러 키를 환경 변수로 전달', accent: '#a996c1' },
      { fromField: 'stringData.PGRST_PASSWORD', toTarget: 'env[].valueFrom.secretKeyRef', mechanism: '지정한 키만 읽기', accent: '#7ca4cc' },
    ],
    yaml: WEB_DB_SECRET.yaml,
    annotations: [
      { id: 'secret-type', startLine: 1, endLine: 6, fieldPath: 'metadata / type', label: '일반 키-값 Secret', category: '식별', required: true, what: 'demo-prod에 db-auth를 선언합니다.', why: 'Pod는 같은 네임스페이스의 Secret을 이름으로 참조합니다.' },
      { id: 'secret-keys', startLine: 7, endLine: 9, fieldPath: 'stringData', label: '예시 비밀번호', category: '설정 주입', required: false, what: 'Kubernetes API가 stringData의 입력을 data에 반영합니다.', why: 'Pod는 환경 변수나 파일을 통해 값을 읽습니다.', pitfall: '운영 자격 증명을 평문 YAML로 Git에 올리지 마세요.' },
    ],
  },
  {
    id: 'pvc',
    kind: 'PersistentVolumeClaim',
    koreanTitle: '영속 스토리지 요청',
    apiVersion: 'v1',
    layer: 'config',
    accent: '#a996c1',
    tagline: '필요한 저장 용량과 접근 모드를 선언해 Pod에서 재사용할 볼륨을 요청합니다.',
    whyItExists: 'PVC는 실제 볼륨을 나타내는 PV에 바인딩됩니다. 기본 StorageClass가 있으면 프로비저너가 PV를 동적으로 만들 수 있습니다.',
    withoutIt: '컨테이너 쓰기 계층이나 emptyDir에 저장한 DB 데이터는 Pod가 바뀌면 사라집니다.',
    keyTakeaway: 'Pod가 교체되어도 PVC는 남습니다. PVC를 삭제했을 때 실제 PV가 남는지는 PV의 회수 정책에 따라 달라집니다.',
    controls: ['Pod의 db-data 볼륨'],
    controlledBy: ['PV 바인더 / StorageClass 프로비저너'],
    relatedScenarioId: WEB_SERVICE_SCENARIO_ID,
    nestingLayers: [
      { label: 'PersistentVolumeClaim', sublabel: 'db-data 이름으로 참조', accent: '#a996c1', annotationId: 'pvc-name' },
      { label: 'spec', sublabel: '접근 모드 · 요청 용량', accent: '#7ca4cc', annotationId: 'pvc-storage' },
    ],
    wiring: [
      { fromField: 'metadata.name', toTarget: 'volumes[].persistentVolumeClaim.claimName', mechanism: '같은 네임스페이스의 Pod에 연결', accent: '#a996c1' },
      { fromField: 'spec.resources.requests.storage', toTarget: 'PersistentVolume', mechanism: '조건이 맞는 PV에 바인딩', accent: '#7ca4cc' },
    ],
    yaml: WEB_DB_CLAIM.yaml,
    annotations: [
      { id: 'pvc-name', startLine: 1, endLine: 5, fieldPath: 'metadata.name / namespace', label: '클레임 식별', category: '식별', required: true, what: 'demo-prod 네임스페이스에 db-data라는 스토리지 요청을 선언합니다.', why: 'Pod가 PVC를 이름으로 참조합니다.' },
      { id: 'pvc-storage', startLine: 6, endLine: 10, fieldPath: 'spec.accessModes / resources.requests.storage', label: '1Gi 스토리지 요청', category: '연결 고리', required: true, what: '단일 노드에서 읽고 쓸 수 있는 스토리지 1Gi를 요청합니다.', why: '접근 모드와 용량이 PV 매칭 조건이 됩니다.', pitfall: 'ReadWriteOnce는 한 노드 기준입니다. 같은 노드의 여러 Pod가 쓸 수 있으므로 DB 복제 전략을 따로 설계하세요.' },
    ],
  },
  {
    id: 'hpa',
    kind: 'HPA',
    koreanTitle: '부하 기반 자동 수평 확장기',
    apiVersion: 'autoscaling/v2',
    layer: 'config',
    accent: '#c89f5d',
    tagline: 'CPU·메모리·커스텀 메트릭을 주기적으로 측정해 목표 임계치에 맞게 Deployment 레플리카 수를 자동 증감시키는 컨트롤러',
    whyItExists:
      '새벽에는 최소 파드만 띄워 비용을 아끼고, 트래픽 스파이크가 올 때는 목표 메트릭을 기준으로 복제본을 조정합니다. 측정, 스케줄링, 앱 시작에 걸리는 시간은 환경에 따라 달라집니다.',
    withoutIt:
      '평상시에도 최대 피크 기준으로 파드를 과다 띄워두거나, 갑작스런 부하 때 수동으로 scale 해야 합니다.',
    keyTakeaway:
      'HPA는 scaleTargetRef로 지정한 워크로드의 scale 하위 리소스를 갱신합니다. 대상 워크로드의 컨트롤러가 Pod 수를 맞춥니다.',
    controls: ['Deployment.spec.replicas 조절'],
    controlledBy: ['HPA 컨트롤러 (리소스 메트릭은 보통 Metrics Server)'],
    relatedScenarioId: 'hpa-autoscale',
    nestingLayers: [
      {
        label: 'HPA (autoscaling/v2)',
        sublabel: '15초 주기 목표 메트릭 계산 루프',
        accent: '#c89f5d',
        annotationId: 'hpa-target',
      },
      {
        label: 'minReplicas ~ maxReplicas',
        sublabel: 'HPA가 요청할 목표 복제본 수의 범위',
        accent: '#6ca88e',
        annotationId: 'hpa-bounds',
      },
      {
        label: 'behavior.scaleDown',
        sublabel: '안정화 윈도우 (플래핑 방지)',
        accent: '#7ca4cc',
        annotationId: 'hpa-behavior',
      },
    ],
    wiring: [
      {
        fromField: 'spec.scaleTargetRef (Deployment/demo-web)',
        toTarget: 'Deployment (demo-web)',
        mechanism: 'replicas 수치 자동 업데이트',
        accent: '#c89f5d',
      },
      {
        fromField: 'metrics[].resource.cpu (60%)',
        toTarget: 'Pod resources.requests.cpu',
        mechanism: '현재 사용량 / requests 비율 계산',
        accent: '#7ca4cc',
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
        why: '이 예제에서는 HPA가 Deployment의 목표 복제본 수를 바꾸고 Deployment와 ReplicaSet 컨트롤러가 실제 Pod 수를 맞춥니다.',
      },
      {
        id: 'hpa-bounds',
        startLine: 11,
        endLine: 12,
        fieldPath: 'spec.minReplicas / maxReplicas',
        label: '최소 · 최대 안전 범위',
        category: '스케일링',
        required: true,
        what: '이 예제에서 HPA는 목표 복제본 수를 2~6 사이로 조정합니다. maxReplicas는 필수이고 minReplicas는 생략하면 기본값이 1입니다.',
        why: '이 범위는 목표 개수를 제한합니다. 실제 Ready Pod 수는 노드 용량, 앱 상태와 롤아웃 진행 상황에 따라 달라집니다.',
      },
      {
        id: 'hpa-metrics',
        startLine: 13,
        endLine: 19,
        fieldPath: 'spec.metrics',
        label: '확장 기준 메트릭 (CPU 60%)',
        category: '스케일링',
        required: true,
        what: 'CPU requests 대비 평균 사용률 60%가 목표입니다. HPA는 허용 오차, 누락된 지표, 확장 정책을 고려해 복제본 수를 조정합니다.',
        why: '예: requests 100m 기준 실제 사용량이 86m(86%)이면 기본 계산은 ceil(2 × 86/60) = 3개입니다.',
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
        what: '최근 300초 동안의 권장 복제본 수 중 높은 값을 사용해 급격한 축소를 완화합니다.',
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
    accent: '#7ca4cc',
    tagline: 'Git 저장소의 특정 경로(Kustomize/Helm)를 클러스터의 특정 네임스페이스와 지속적으로 일치시키는 GitOps 제어 루프',
    whyItExists:
      'GitOps는 Git을 단일 진실 원천으로 삼는 방법론이고, Argo CD는 이를 K8s에서 구현한 도구입니다(VCS와 Git의 관계). GitLab Runner 같은 외부 CI와 달리 Argo CD 컨트롤러는 클러스터 내부에서 Pull 방식으로 Git과 실제 상태를 계속 비교·동기화합니다.',
    withoutIt:
      '누군가 터미널에서 수동으로 kubectl scale을 쳐도 Git과 실제 상태의 차이를 감지하고 복구하는 절차를 별도로 운영해야 합니다.',
    keyTakeaway:
      'automated.prune(Git에서 제거한 관리 리소스 정리)과 automated.selfHeal(수동 변경 자동 원복)이 실무 GitOps 자동화의 양대 축입니다.',
    controls: ['Ingress', 'Service', 'Deployment', 'ConfigMap 전체 동기화'],
    controlledBy: ['Git Repository (HEAD / Branch)'],
    relatedScenarioId: 'drift-recovery',
    nestingLayers: [
      {
        label: 'Argo CD Application (argocd ns)',
        sublabel: 'Git 상태 vs Live 클러스터 Diff 엔진',
        accent: '#7ca4cc',
        annotationId: 'argo-source',
      },
      {
        label: 'spec.destination',
        sublabel: '반영할 타깃 클러스터 · 네임스페이스',
        accent: '#6ca88e',
        annotationId: 'argo-dest',
      },
      {
        label: 'syncPolicy.automated',
        sublabel: 'prune (잉여 삭제) + selfHeal (드리프트 원복)',
        accent: '#c89f5d',
        annotationId: 'argo-policy',
      },
    ],
    wiring: [
      {
        fromField: 'spec.source (repoURL + path)',
        toTarget: 'Git Repository (overlays/prod)',
        mechanism: 'Kustomize/Helm 렌더링 & HEAD 폴링',
        accent: '#7ca4cc',
      },
      {
        fromField: 'spec.destination (namespace: demo-prod)',
        toTarget: 'Target K8s Namespace',
        mechanism: '선언된 모든 매니페스트 일괄 Apply',
        accent: '#6ca88e',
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
    repoURL: ${LAB_LOCAL_GIT_IN_CLUSTER}
    targetRevision: main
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
        what: '기본 설정에서는 Application을 Argo CD 설치 네임스페이스에 만듭니다. 별도 네임스페이스에서 관리하려면 Argo CD와 AppProject에 허용 목록을 설정합니다.',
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
        what: 'Git 저장소의 브랜치·태그·커밋(또는 HEAD)과 렌더링할 경로를 지정합니다.',
        why: '폴더 안에 kustomization.yaml이나 Helm Chart가 있으면 Argo CD가 클러스터에 적용하기 직전에 kustomize build 또는 helm template(values.yaml 변수 주입)을 렌더링해 최종 YAML을 만듭니다. 기본 Argo CD는 레지스트리(Harbor 등)가 아니라 Git 매니페스트의 변경(예: 이미지 태그)을 감시합니다.',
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
        what: 'automated가 있고 enabled가 false가 아니면 자동 동기화합니다. prune은 Git에서 사라진 관리 리소스를 삭제하며 selfHeal은 Live 변경을 되돌립니다.',
        why: 'selfHeal: true 덕분에 누군가 수동으로 replicas를 바꿔도 Git 선언 상태로 자동 복구됩니다.',
        pitfall: 'HPA와 함께 쓰면 Git에서 replicas를 생략하거나 ignoreDifferences와 RespectIgnoreDifferences=true를 함께 사용합니다. prune으로 앱을 비우려면 allowEmpty도 켜야 합니다.',
      },
    ],
  },
]
