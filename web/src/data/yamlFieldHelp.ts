import { EVENT_ID, getScalarValue, parseEvents, SCALAR_STYLE } from 'js-yaml'

type Explanation = string | ((value: string) => string)

const shared: Record<string, Explanation> = {
  apiVersion: (v) => `${v} API 그룹·버전으로 이 선언을 해석합니다. 클러스터가 해당 API를 제공해야 적용할 수 있습니다.`,
  kind: (v) => `${v} 리소스를 선언합니다. kind와 apiVersion이 함께 Kubernetes의 API 스키마를 결정합니다.`,
  metadata: '리소스의 이름, 네임스페이스, 라벨 등을 정의합니다.',
  'metadata.name': (v) => `이 리소스의 이름은 ${v}입니다. 같은 종류와 네임스페이스 안에서 고유해야 합니다.`,
  'metadata.namespace': (v) => `${v} 네임스페이스에 이 리소스를 둡니다.`,
  'metadata.labels': '라벨은 리소스를 분류하거나 선택자가 대상을 찾는 데 쓰이는 키와 값입니다.',
  'metadata.labels.*': (v) => `이 라벨에는 ${v} 값이 붙습니다. 선택자는 키와 값이 모두 맞는 리소스를 찾습니다.`,
  'metadata.annotations': 'Kubernetes나 개별 컨트롤러가 사용하는 메타데이터입니다. 라벨 선택자에는 쓰이지 않습니다.',
  'metadata.ownerReferences': '소유자의 종류·이름·UID를 기록합니다. Kubernetes의 종속 리소스 정리에 사용됩니다.',
  'metadata.ownerReferences[].apiVersion': '소유자 리소스의 API 버전입니다.',
  'metadata.ownerReferences[].kind': (v) => `소유자 리소스의 종류는 ${v}입니다.`,
  'metadata.ownerReferences[].name': (v) => `이름이 ${v}인 소유자를 참조합니다.`,
  'metadata.ownerReferences[].uid': '소유자 객체의 고유 ID입니다. 같은 이름으로 다시 만든 객체의 UID는 달라집니다.',
  'metadata.ownerReferences[].controller': (v) => v === 'true' ? '이 소유자는 이 리소스를 관리하는 컨트롤러입니다.' : '이 소유자를 관리 컨트롤러로 표시하지 않습니다.',
  spec: '리소스가 가져야 할 목표 상태를 선언합니다.',
  status: '컨트롤러가 관찰한 현재 상태입니다. 일반적으로 배포 YAML에서 관리하지 않습니다.',
}

const podSpec: Record<string, Explanation> = {
  containers: 'Pod에서 실행할 컨테이너 목록입니다. 컨테이너들은 Pod IP와 포트 공간을 공유합니다.',
  'containers[].name': (v) => `Pod 안에서 이 컨테이너의 이름을 ${v}로 정합니다. 컨테이너 이름은 Pod 안에서 고유해야 합니다.`,
  'containers[].image': (v) => `${v} 이미지를 받아 컨테이너를 실행합니다. 이름 뒤의 :태그로 버전을 선택하고, 내용까지 고정하려면 @sha256: 다이제스트를 사용합니다. 레지스트리 주소가 생략되면 Docker Hub에서, 사내 환경에서는 Harbor 등 지정 레지스트리에서 Pull합니다.`,
  'containers[].ports': '컨테이너가 사용하는 포트 목록입니다. 실제 리슨은 앱이 담당합니다.',
  'containers[].ports[].name': (v) => `Service targetPort나 HTTP 프로브가 이 포트를 ${v}라는 이름으로 참조할 수 있습니다.`,
  'containers[].ports[].containerPort': (v) => `컨테이너의 예상 리슨 포트는 ${v}입니다. 이 값을 선언해도 앱이 포트를 열거나 외부에 공개하지는 않습니다.`,
  'containers[].envFrom': 'ConfigMap 또는 Secret의 여러 키를 환경 변수로 주입합니다. 실행 중인 컨테이너의 환경 변수는 자동 갱신되지 않습니다.',
  'containers[].envFrom[].configMapRef': '같은 네임스페이스의 ConfigMap을 환경 변수 원본으로 참조합니다.',
  'containers[].envFrom[].configMapRef.name': (v) => `컨테이너를 시작할 때 ConfigMap ${v}의 값을 환경 변수로 읽습니다.`,
  'containers[].envFrom[].secretRef': '같은 네임스페이스의 Secret 키를 컨테이너 환경 변수로 읽습니다.',
  'containers[].envFrom[].secretRef.name': (v) => `Secret ${v}를 환경 변수의 원본으로 참조합니다.`,
  'containers[].env': '컨테이너 환경 변수를 지정합니다. valueFrom으로 ConfigMap이나 Secret의 개별 키를 참조할 수 있습니다.',
  'containers[].env[].valueFrom.secretKeyRef': '같은 네임스페이스의 Secret에서 키 하나를 읽습니다.',
  'containers[].env[].valueFrom.secretKeyRef.name': (v) => `Secret ${v}를 참조합니다.`,
  'containers[].env[].valueFrom.secretKeyRef.key': (v) => `Secret의 ${v} 키를 이 환경 변수에 주입합니다.`,
  'containers[].env[].valueFrom.configMapKeyRef': '같은 네임스페이스의 ConfigMap에서 키 하나를 읽습니다.',
  'containers[].volumeMounts': 'Pod에 선언된 볼륨을 컨테이너의 파일 경로에 연결합니다.',
  'containers[].volumeMounts[].name': (v) => `Pod의 volumes에서 이름이 ${v}인 볼륨을 찾습니다.`,
  'containers[].volumeMounts[].mountPath': (v) => `컨테이너의 ${v}에 볼륨을 마운트합니다.`,
  'containers[].volumeMounts[].subPath': (v) => `볼륨 전체 대신 ${v}만 마운트합니다. ConfigMap의 변경은 이 마운트에 자동 반영되지 않습니다.`,
  volumes: 'Pod의 컨테이너가 연결할 볼륨 원본을 정의합니다.',
  'volumes[].configMap.name': (v) => `ConfigMap ${v}의 데이터를 파일로 마운트합니다.`,
  'volumes[].secret.secretName': (v) => `Secret ${v}의 데이터를 파일로 마운트합니다.`,
  'volumes[].persistentVolumeClaim': '같은 네임스페이스에 있고 PV에 바인딩된 PVC를 사용합니다.',
  'volumes[].persistentVolumeClaim.claimName': (v) => `PVC ${v}가 가리키는 저장 공간을 이 Pod에 연결합니다.`,
  'containers[].resources': '컨테이너의 자원 요청량(requests)과 한도(limits)를 정의합니다.',
  'containers[].resources.requests': '스케줄러가 노드 배치에 사용하는 자원 요청량입니다.',
  'containers[].resources.requests.cpu': (v) => `CPU ${v}를 요청합니다. 100m은 CPU 0.1개이며, HPA CPU 사용률의 분모가 됩니다.`,
  'containers[].resources.requests.memory': (v) => `메모리 ${v}를 요청합니다. 스케줄러가 이 양을 수용할 수 있는 노드를 찾습니다.`,
  'containers[].resources.limits': 'CPU는 한도에 맞춰 제한되고, 메모리 한도를 넘으면 컨테이너가 OOM 종료될 수 있습니다.',
  'containers[].resources.limits.cpu': (v) => `CPU가 ${v}를 넘겨 쓰려 하면 런타임이 사용 시간을 제한합니다.`,
  'containers[].resources.limits.memory': (v) => `메모리 한도는 ${v}입니다. 초과 사용은 컨테이너 OOM 종료로 이어질 수 있습니다.`,
}

for (const [probe, effect] of [
  ['readinessProbe', '실패 기준을 넘기면 Pod가 NotReady가 되어 보통 Service 트래픽 대상에서 빠집니다.'],
  ['livenessProbe', '실패 기준을 넘기면 kubelet이 컨테이너를 재시작합니다.'],
  ['startupProbe', '이 프로브에 성공할 때까지 readiness와 liveness 검사를 시작하지 않습니다. 실패 기준을 넘기면 컨테이너를 종료합니다.'],
]) {
  const path = `containers[].${probe}`
  podSpec[path] = effect
  podSpec[`${path}.httpGet`] = 'kubelet이 HTTP GET으로 검사합니다. 응답 코드 200~399는 성공입니다.'
  podSpec[`${path}.httpGet.path`] = (v) => `헬스 검사에 ${v} 경로로 HTTP GET을 보냅니다.`
  podSpec[`${path}.httpGet.port`] = (v) => `Pod의 ${v} 포트로 검사합니다. 컨테이너 포트 번호나 이름을 쓸 수 있습니다.`
  podSpec[`${path}.initialDelaySeconds`] = (v) => `검사 시작 전 ${v}초를 기다립니다.`
  podSpec[`${path}.periodSeconds`] = (v) => `검사 간격의 기준은 ${v}초입니다.`
  podSpec[`${path}.failureThreshold`] = (v) => `검사가 연속 ${v}번 실패하면 프로브 실패로 처리합니다.`
}

const workload: Record<string, Explanation> = {
  'spec.replicas': (v) => `Pod 복제본 ${v}개가 목표입니다.${v === '0' ? ' 0이면 이 워크로드의 Pod를 모두 내려둡니다.' : ' 시작 중인 Pod도 복제본 수에 포함되며, Ready 수는 별도로 표시됩니다.'}`,
  'spec.selector': '이 워크로드가 관리할 Pod의 라벨 조건입니다. Pod 템플릿의 라벨이 이 조건에 맞아야 합니다.',
  'spec.selector.matchLabels': '지정한 모든 라벨 키와 값이 일치해야 선택됩니다.',
  'spec.selector.matchLabels.*': (v) => `이 라벨 값이 ${v}인 Pod를 선택합니다. Pod 템플릿에도 같은 키와 값이 필요합니다.`,
  'spec.template': '새 Pod를 생성할 때 복제하는 설계도입니다. Deployment의 Pod 템플릿 변경은 새 롤아웃을 시작합니다.',
  'spec.template.metadata': '생성될 Pod의 라벨과 어노테이션을 선언합니다.',
  'spec.template.metadata.labels': '생성될 모든 Pod에 붙일 라벨입니다. Service와 워크로드가 이 라벨을 선택에 사용합니다.',
  'spec.template.metadata.labels.*': (v) => `새 Pod에 이 라벨을 ${v} 값으로 붙입니다. Service나 워크로드의 선택자와 비교할 수 있습니다.`,
  'spec.template.spec': 'Pod 안에서 실행할 컨테이너와 실행 조건을 선언합니다.',
}

const serviceTypes: Record<string, string> = {
  ClusterIP: '클러스터 내부 가상 IP로 노출합니다. type을 생략했을 때의 기본값입니다.',
  NodePort: 'ClusterIP에 더해 각 노드의 지정 포트에서도 접근할 수 있게 합니다.',
  LoadBalancer: '환경의 로드밸런서 구현에 Service 외부 노출을 요청합니다.',
  ExternalName: 'Service DNS 이름을 외부 DNS 이름에 대한 CNAME으로 연결합니다.',
}

function choice(value: string, choices: Record<string, string>, fallback: string) {
  return Object.hasOwn(choices, value) ? choices[value] : fallback
}

const perKind: Record<string, Record<string, Explanation>> = {
  Deployment: {
    ...workload,
    'spec.revisionHistoryLimit': (v) => `정리 전 보관할 이전 ReplicaSet 수입니다. ${v === '0' ? '0은 완료된 롤아웃의 이전 이력을 보관하지 않으므로 해당 리비전으로 롤백할 수 없습니다.' : `최대 ${v}개의 이전 리비전을 남깁니다.`}`,
    'spec.strategy': 'Pod 템플릿이 변경될 때 이전 복제본을 교체하는 방식을 정합니다.',
    'spec.strategy.type': (v) => choice(v, {
      Recreate: '이전 리비전의 Pod를 종료한 뒤 새 리비전의 Pod를 생성합니다. 서비스가 중단될 수 있습니다.',
      RollingUpdate: '새 Pod를 늘리고 이전 Pod를 줄이면서 점진적으로 교체합니다.',
    }, 'Deployment 배포 전략에는 RollingUpdate와 Recreate를 사용할 수 있습니다.'),
    'spec.strategy.rollingUpdate': 'RollingUpdate에서 허용하는 초과 Pod와 가용 복제본 감소를 정합니다.',
    'spec.strategy.rollingUpdate.maxSurge': (v) => `롤아웃 중 목표 복제본 수를 ${v}만큼 초과할 수 있습니다. 백분율인 경우 올림합니다.`,
    'spec.strategy.rollingUpdate.maxUnavailable': (v) => v === '0' ? '롤아웃 중 가용 복제본을 목표 개수 아래로 줄이지 않습니다. maxSurge도 동시에 0일 수는 없습니다.' : `롤아웃 중 가용 복제본이 목표보다 최대 ${v}만큼 적을 수 있습니다. 백분율은 내림합니다.`,
  },
  ReplicaSet: workload,
  StatefulSet: {
    ...workload,
    'spec.template': 'Pod 템플릿입니다. 컨트롤러는 db-0처럼 순번이 붙은 이름으로 Pod를 관리합니다.',
    'spec.serviceName': (v) => `Headless Service ${v}가 db-0.${v} 같은 안정적인 Pod DNS 이름을 제공합니다.`,
    'spec.volumeClaimTemplates': '복제본마다 별도 PVC를 만들어 각 Pod가 자기 저장 공간을 사용하게 합니다.',
  },
  EndpointSlice: {
    'metadata.labels.kubernetes.io/service-name': (v) => `이 EndpointSlice가 ${v} Service에 속함을 표시합니다.`,
    addressType: (v) => `이 목록의 엔드포인트는 ${v} 주소를 사용합니다.`,
    ports: '이 EndpointSlice의 엔드포인트가 사용하는 포트 목록입니다.',
    endpoints: 'Service가 발견한 백엔드의 주소와 상태를 기록합니다.',
    'endpoints[].addresses': '이 엔드포인트의 IP 주소입니다.',
    'endpoints[].targetRef.name': (v) => `이 엔드포인트가 가리키는 백엔드 객체의 이름은 ${v}입니다.`,
    'endpoints[].conditions.ready': (v) => v === 'false' ? '보통 새 요청에 사용하지 않는 엔드포인트입니다.' : 'Service 트래픽을 받을 수 있는지 표시합니다.',
    'endpoints[].conditions.serving': '종료 여부와 별도로 백엔드의 응답 준비 상태를 나타냅니다.',
    'endpoints[].conditions.terminating': '이 엔드포인트의 Pod가 종료 절차에 들어갔는지 나타냅니다.',
  },
  Service: {
    'spec.type': (v) => choice(v, serviceTypes, 'Service를 어느 주소와 범위에서 노출할지 정합니다.'),
    'spec.clusterIP': (v) => v === 'None' ? 'Headless Service입니다. 가상 IP 없이 DNS로 엔드포인트 주소를 찾습니다.' : `Service의 내부 가상 IP를 ${v}로 요청합니다.`,
    'spec.selector': '이 네임스페이스에서 라벨이 일치하는 Pod를 백엔드로 연결합니다. 선택자를 생략하면 EndpointSlice가 자동으로 만들어지지 않습니다.',
    'spec.selector.*': (v) => `이 라벨 값이 ${v}인 Pod가 백엔드 후보입니다. 보통 Ready 엔드포인트가 트래픽을 받습니다.`,
    'spec.ports': '클라이언트가 접속하는 Service 포트와 백엔드 포트의 매핑입니다.',
    'spec.ports[].name': (v) => `이 Service 포트를 ${v}로 부릅니다. Ingress 등에서 포트 번호 대신 참조할 수 있습니다.`,
    'spec.ports[].port': (v) => `클라이언트가 Service에 접속할 때 사용하는 포트는 ${v}입니다.`,
    'spec.ports[].targetPort': (v) => /^\d+$/.test(v) ? `백엔드 Pod에서 앱이 실제로 리슨하는 ${v} 포트로 전달합니다.` : `Pod에 선언된 ${v} 이름의 컨테이너 포트로 전달합니다.`,
    'spec.ports[].protocol': (v) => `이 포트는 ${v} 프로토콜을 사용합니다. 생략하면 TCP입니다.`,
    'spec.ports[].nodePort': (v) => `노드 주소에서 접근할 포트 ${v}입니다. NodePort나 이를 사용하는 LoadBalancer에서 설정합니다.`,
    'spec.publishNotReadyAddresses': (v) => v === 'true' ? 'Ready가 아닌 Pod도 서비스 발견을 위해 게시할 수 있습니다.' : '보통 준비된 엔드포인트만 트래픽 대상으로 사용됩니다.',
  },
  Ingress: {
    'metadata.annotations.traefik.ingress.kubernetes.io/router.entrypoints': (v) => `이 라우터를 Traefik의 ${v} 엔트리포인트에 연결합니다. 엔트리포인트 이름과 실제 리슨 포트는 Traefik 설정에서 정합니다.`,
    'spec.ingressClassName': (v) => `IngressClass ${v}를 참조합니다. 이 클래스를 처리하는 컨트롤러가 트래픽 경로를 구성합니다.`,
    'spec.rules': 'Host와 HTTP 경로별 백엔드 매핑을 선언합니다.',
    'spec.rules[].host': (v) => `HTTP Host가 ${v}인 요청을 매칭합니다. 이 값을 설정해도 DNS 레코드가 생성되지는 않습니다.`,
    'spec.rules[].http': 'HTTP 요청에 적용하는 라우팅 규칙입니다.',
    'spec.rules[].http.paths': '경로별 매칭 방식과 서비스 백엔드를 지정합니다.',
    'spec.rules[].http.paths[].path': (v) => `요청 경로를 ${v}와 비교합니다. 어떻게 비교할지는 pathType이 결정합니다.`,
    'spec.rules[].http.paths[].pathType': (v) => choice(v, {
      Prefix: '경로 세그먼트 단위의 접두어 매칭입니다. /api는 /api/v1과 일치하지만 /apix와는 일치하지 않습니다.',
      Exact: '경로 전체가 대소문자까지 정확히 일치해야 합니다.',
      ImplementationSpecific: '경로 매칭 방식은 이 Ingress의 컨트롤러가 정합니다.',
    }, '경로 매칭 유형을 정합니다. Prefix, Exact, ImplementationSpecific을 사용할 수 있습니다.'),
    'spec.rules[].http.paths[].backend': '경로가 일치했을 때 요청을 보낼 백엔드입니다.',
    'spec.rules[].http.paths[].backend.service': '이 Ingress와 같은 네임스페이스의 Service를 참조합니다.',
    'spec.rules[].http.paths[].backend.service.name': (v) => `Service ${v}로 라우팅합니다. Service가 Ingress와 같은 네임스페이스에 있어야 합니다.`,
    'spec.rules[].http.paths[].backend.service.port': 'Service의 port 번호 또는 Service 포트의 이름을 가리킵니다.',
    'spec.rules[].http.paths[].backend.service.port.number': (v) => `Service가 노출한 ${v}번 port를 선택합니다. Pod 쪽 포트는 Service의 targetPort에서 정합니다.`,
    'spec.rules[].http.paths[].backend.service.port.name': (v) => `Service에서 이름이 ${v}인 포트를 선택합니다.`,
    'spec.tls': 'HTTPS에 사용할 호스트와 인증서 Secret을 지정합니다. 실제 TLS 종료는 컨트롤러가 수행합니다.',
  },
  HTTPRoute: {
    'spec.parentRefs': 'HTTPRoute가 연결될 Gateway 등의 상위 리소스를 지정합니다.',
    'spec.parentRefs[].name': (v) => `Gateway ${v}에 연결을 요청합니다. Gateway 리스너가 이 Route를 허용해야 합니다.`,
    'spec.hostnames': '이 HTTPRoute를 적용할 요청 호스트 이름의 목록입니다.',
    'spec.rules': '요청을 어떻게 매칭하고 어느 백엔드로 전달할지 정합니다.',
    'spec.rules[].matches': '경로, 헤더 등 요청 매칭 조건의 목록입니다.',
    'spec.rules[].matches[].path': 'HTTP 경로에 대한 매칭 조건입니다.',
    'spec.rules[].matches[].path.type': (v) => `요청 경로를 ${v} 방식으로 비교합니다.`,
    'spec.rules[].matches[].path.value': (v) => `이 규칙은 요청 경로를 ${v}와 비교합니다.`,
    'spec.rules[].backendRefs': '규칙에 맞은 요청을 전달할 백엔드입니다. 여러 백엔드의 상대 가중치로 트래픽을 나눌 수 있습니다.',
    'spec.rules[].backendRefs[].name': (v) => `Service ${v}를 백엔드로 참조합니다.`,
    'spec.rules[].backendRefs[].port': (v) => `백엔드 Service의 ${v} 포트로 연결합니다.`,
    'spec.rules[].backendRefs[].weight': (v) => `이 백엔드 가중치는 ${v}입니다. 전체 가중치 합에 대한 비율로 요청을 배분하며 0이면 요청을 배정하지 않습니다.`,
  },
  ConfigMap: {
    data: '일반 설정을 문자열 키와 값으로 저장합니다. 볼륨이나 환경 변수로 Pod에 제공할 수 있습니다.',
    'data.*': '이 키의 값을 문자열 설정으로 저장합니다. 환경 변수로 주입했다면 새 컨테이너부터 변경된 값을 읽습니다.',
    binaryData: '바이너리 설정을 Base64 인코딩된 값으로 보관합니다.',
    immutable: (v) => v === 'true' ? '이 ConfigMap의 data와 binaryData를 바꿀 수 없습니다.' : '이 ConfigMap의 data와 binaryData를 갱신할 수 있습니다.',
  },
  Secret: {
    type: 'TLS 등 특정 유형을 선언하거나 일반 키-값 용도에 Opaque를 사용합니다.',
    data: '값을 Base64로 인코딩해 저장합니다. 민감 데이터 보호에는 별도의 암호화와 접근 제어가 필요합니다.',
    'data.*': '이 키의 Base64 값입니다. 읽기 권한이 있는 주체는 원래 값을 복원할 수 있습니다.',
    stringData: '평문으로 작성하는 입력 필드입니다. API 서버가 data로 변환해 저장합니다.',
    'stringData.*': 'API 서버가 이 키의 값을 data에 반영합니다. 실습 YAML에는 예시 값만 사용하세요.',
  },
  PersistentVolumeClaim: {
    'spec.accessModes': '요청하는 볼륨 접근 방식을 지정합니다. ReadWriteOnce는 단일 노드에서 읽기·쓰기가 가능하다는 뜻입니다.',
    'spec.resources.requests.storage': (v) => `최소 ${v}의 스토리지를 요청합니다.`,
    'spec.storageClassName': (v) => v ? `StorageClass ${v}를 사용합니다.` : '빈 문자열은 기본 StorageClass의 동적 프로비저닝을 사용하지 않겠다는 뜻입니다.',
    'spec.volumeName': (v) => `PersistentVolume ${v}를 지정합니다. 호환 가능한 볼륨이어야 Binding이 완료됩니다.`,
    'status.phase': (v) => `PVC의 관찰 상태는 ${v}입니다. Bound이면 PV에 바인딩됐습니다.`,
  },
  HorizontalPodAutoscaler: {
    'spec.scaleTargetRef': '같은 네임스페이스에서 복제본 수를 조절할 워크로드를 가리킵니다.',
    'spec.scaleTargetRef.apiVersion': (v) => `스케일 대상의 API 버전은 ${v}입니다.`,
    'spec.scaleTargetRef.kind': (v) => `스케일 대상은 ${v} 리소스입니다.`,
    'spec.scaleTargetRef.name': (v) => `${v} 워크로드의 scale 하위 리소스를 통해 복제본 수를 조절합니다.`,
    'spec.minReplicas': (v) => `HPA의 목표 복제본 수 하한은 ${v}입니다.`,
    'spec.maxReplicas': (v) => `HPA가 요청하는 목표 복제본 수의 상한은 ${v}입니다.`,
    'spec.metrics': '스케일링 판단에 사용할 메트릭입니다. 여러 메트릭으로 계산하면 가장 큰 권장 복제본 수를 선택합니다.',
    'spec.metrics[].type': (v) => `메트릭 소스 유형은 ${v}입니다. Resource는 Pod의 CPU나 메모리 같은 리소스 지표를 사용합니다.`,
    'spec.metrics[].resource': 'Pod에서 측정한 CPU나 메모리 같은 리소스 지표를 사용합니다.',
    'spec.metrics[].resource.name': (v) => `스케일링에 ${v} 리소스 메트릭을 사용합니다.`,
    'spec.metrics[].resource.target': '이 지표에서 HPA가 맞추려는 목표값입니다.',
    'spec.metrics[].resource.target.type': (v) => v === 'Utilization' ? '컨테이너 requests 대비 사용률을 백분율로 계산합니다.' : `${v} 유형의 절대 메트릭 값을 기준으로 스케일을 판단합니다.`,
    'spec.metrics[].resource.target.averageUtilization': (v) => `requests 대비 평균 사용률 ${v}%를 목표로 합니다. 허용 오차와 안정화 정책도 적용됩니다.`,
    'spec.behavior': '복제본 수를 늘리거나 줄이는 속도와 안정화 정책을 제어합니다.',
    'spec.behavior.scaleDown': '축소 시 안정화 구간과 축소 속도를 조절합니다.',
    'spec.behavior.scaleDown.stabilizationWindowSeconds': (v) => `최근 ${v}초 동안의 권장 복제본 수 중 가장 높은 값을 사용해 급격한 축소를 완화합니다.`,
  },
  Application: {
    'metadata.namespace': (v) => `Argo CD의 Application 객체를 ${v}에 둡니다. 배포 대상은 spec.destination에서 별도로 지정합니다.`,
    'spec.project': (v) => `AppProject ${v}의 허용 저장소, 목적지 및 리소스 정책을 적용합니다.`,
    'spec.source': '원하는 상태를 렌더링할 저장소와 리비전, 경로를 지정합니다.',
    'spec.source.repoURL': (v) => `Argo CD가 ${v}에서 매니페스트 원본을 가져옵니다.`,
    'spec.source.targetRevision': (v) => v === 'HEAD' ? '원격 Git 저장소의 기본 브랜치가 가리키는 커밋을 추적합니다.' : `Git 브랜치, 태그 또는 커밋 ${v}를 추적합니다. 커밋 SHA를 지정하면 리비전이 고정됩니다.`,
    'spec.source.path': (v) => `저장소의 ${v} 경로를 렌더링합니다. kustomization.yaml이 있으면 Kustomize를 사용합니다.`,
    'spec.destination': '렌더링한 선언을 적용할 클러스터와 대상 네임스페이스를 지정합니다.',
    'spec.destination.server': (v) => v === 'https://kubernetes.default.svc' ? 'Argo CD가 실행 중인 클러스터의 Kubernetes API를 가리킵니다.' : `${v}에 등록된 Kubernetes 클러스터를 배포 대상으로 사용합니다.`,
    'spec.destination.namespace': (v) => `선언에 네임스페이스가 없는 네임스페이스 범위 리소스를 ${v}에 적용합니다.`,
    'spec.syncPolicy': '자동 동기화와 동기화 시 적용 옵션을 정합니다.',
    'spec.syncPolicy.automated': '이 블록이 있고 enabled가 false가 아니면 Argo CD가 자동 동기화를 수행합니다.',
    'spec.syncPolicy.automated.enabled': (v) => v === 'false' ? '다른 automated 옵션이 켜져 있어도 자동 동기화를 수행하지 않습니다.' : '자동 동기화를 켭니다. automated 블록 안에서 이 값을 생략하거나 null로 두어도 활성화됩니다.',
    'spec.syncPolicy.automated.prune': (v) => v === 'true' ? '자동 동기화에서 원본에 사라진 관리 리소스를 삭제합니다. 전체 삭제에는 allowEmpty도 필요합니다.' : '자동 동기화에서 원본에 사라진 관리 리소스를 삭제하지 않습니다.',
    'spec.syncPolicy.automated.selfHeal': (v) => v === 'true' ? '자동 동기화가 활성 상태라면 Live에서 수동으로 바뀐 관리 필드를 원하는 상태로 되돌립니다.' : '이 애플리케이션의 Live 변경만으로 자동 복구를 트리거하지 않습니다.',
    'spec.syncPolicy.automated.allowEmpty': (v) => v === 'true' ? '자동 prune 사용 시 원본이 비어 있어도 관리 리소스 전체 삭제를 허용합니다.' : '원본이 비어 있는 경우 자동 prune으로 전체 삭제하는 것을 막습니다.',
    'spec.syncPolicy.syncOptions': '동기화 옵션 목록입니다. CreateNamespace=true는 대상 네임스페이스 생성을, RespectIgnoreDifferences=true는 동기화 중 차이 무시를 활성화합니다.',
    'spec.ignoreDifferences': '지정한 필드를 상태 비교에서 제외합니다. 기존 리소스 동기화에도 적용하려면 RespectIgnoreDifferences=true를 함께 설정합니다.',
  },
}

export interface YamlField {
  start: number
  end: number
  path: string
  value: string
  description: string
}

function fieldExplanation(fields: Record<string, Explanation>, path: string) {
  return Object.hasOwn(fields, path) ? fields[path] : undefined
}

interface MappingKey {
  path: string[]
  start: number
  end: number
  value: string
  displayValue: string
}

export function getYamlFields(source: string): YamlField[][] {
  let events: ReturnType<typeof parseEvents>
  try {
    events = parseEvents(source, {})
  } catch {
    return []
  }

  function scalarRange(event: Extract<(typeof events)[number], { type: typeof EVENT_ID.SCALAR }>) {
    const quoted = event.style === SCALAR_STYLE.SINGLE_QUOTED || event.style === SCALAR_STYLE.DOUBLE_QUOTED
    return { start: event.valueStart - Number(quoted), end: event.valueEnd + Number(quoted) }
  }

  let index = 0
  function readNode(path: string[], keys: MappingKey[]) {
    const event = events[index++]
    if (event.type === EVENT_ID.SEQUENCE) {
      const itemPath = [...path.slice(0, -1), `${path.at(-1) ?? ''}[]`]
      while (events[index].type !== EVENT_ID.POP) readNode(itemPath, keys)
      index++
    } else if (event.type === EVENT_ID.MAPPING) {
      while (events[index].type !== EVENT_ID.POP) {
        const key = events[index]
        readNode(path, [])
        if (key.type !== EVENT_ID.SCALAR || key.valueStart < 0) {
          readNode(path, keys)
          continue
        }

        const nextPath = [...path, getScalarValue(source, key)]
        const valueEvent = events[index]
        let value = ''
        let displayValue = ''
        if (valueEvent.type === EVENT_ID.SCALAR && valueEvent.valueStart >= 0) {
          value = getScalarValue(source, valueEvent)
          const range = scalarRange(valueEvent)
          const raw = source.slice(range.start, range.end)
          displayValue = valueEvent.style === SCALAR_STYLE.LITERAL_BLOCK || valueEvent.style === SCALAR_STYLE.FOLDED_BLOCK
            ? '블록 문자열'
            : raw.includes('\n') ? '여러 줄 값' : raw.length > 100 ? `${raw.slice(0, 97)}…` : raw
        } else if (valueEvent.type === EVENT_ID.ALIAS) {
          displayValue = '별칭 참조'
        }

        keys.push({ path: nextPath, ...scalarRange(key), value, displayValue })
        readNode(nextPath, keys)
      }
      index++
    }
  }

  const lineRanges = source.split('\n').map((line) => line.length + 1)
  const lines: YamlField[][] = []
  let line = 0
  let lineStart = 0
  while (index < events.length) {
    index++ // Document start
    const keys: MappingKey[] = []
    readNode([], keys)
    index++ // Document end
    const kind = keys.find((key) => key.path.length === 1 && key.path[0] === 'kind')?.value ?? ''
    const kindHelp = Object.hasOwn(perKind, kind) ? perKind[kind] : {}
    for (const key of keys) {
      while (key.start >= lineStart + lineRanges[line]) lineStart += lineRanges[line++]
      if (key.end >= lineStart + lineRanges[line]) continue
      const path = key.path.join('.')
      const parent = key.path.slice(0, -1).join('.')
      const podField = kind === 'Pod' && path.startsWith('spec.')
        ? path.slice('spec.'.length)
        : (kind === 'Deployment' || kind === 'ReplicaSet' || kind === 'StatefulSet') && path.startsWith('spec.template.spec.')
          ? path.slice('spec.template.spec.'.length)
          : ''
      const wildcard = `${parent}.*`
      const entry = fieldExplanation(kindHelp, path) ?? fieldExplanation(kindHelp, wildcard)
        ?? fieldExplanation(shared, path) ?? fieldExplanation(shared, wildcard)
        ?? fieldExplanation(podSpec, podField)
      if (!entry) continue
      const description = typeof entry === 'function' ? entry(key.value) : entry
      const fields = lines[line] ??= []
      fields.push({
        start: key.start - lineStart,
        end: key.end - lineStart,
        path,
        value: key.displayValue,
        description,
      })
    }
  }
  return lines
}
