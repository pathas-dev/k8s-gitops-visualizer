import { reconcileCluster, type ManagedManifest } from '../engine/k8sReconciler.ts'
import type { ClusterNode, Scenario, ScenarioStep } from '../types/topology'
import { LAB_KUBECTL, LAB_PROD, LAB_WEB_API_REQUEST } from './localLab.ts'

export const WEB_SERVICE_SCENARIO_ID = 'web-service'

const namespace = 'demo-prod'
const origin = 'web.localhost'
const manifest = (id: string, apiVersion: string, kind: string, name: string, body: string): ManagedManifest => ({
  id,
  yaml: `apiVersion: ${apiVersion}
kind: ${kind}
metadata:
  name: ${name}
  namespace: ${namespace}
${body}`,
})

export const WEB_DB_SECRET = manifest('db-auth', 'v1', 'Secret', 'db-auth', `type: Opaque
stringData:
  POSTGRES_PASSWORD: example-db-admin
  PGRST_PASSWORD: example-api-login`)

export const WEB_DB_CLAIM = manifest('db-data', 'v1', 'PersistentVolumeClaim', 'db-data', `spec:
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: 1Gi`)

const content = manifest('web-content', 'v1', 'ConfigMap', 'web-content', `data:
  index.html: |
    <!doctype html>
    <html lang="ko">
      <meta charset="utf-8">
      <title>웹 서비스 실습</title>
      <h1>상품 목록</h1>
      <ul id="items"></ul>
      <script>
        const list = document.querySelector('#items')
        fetch('/api/items?select=name&order=name')
          .then(response => {
            if (!response.ok) throw new Error('API unavailable')
            return response.json()
          })
          .then(items => {
            for (const { name } of items) {
              const row = document.createElement('li')
              row.textContent = name
              list.append(row)
            }
          })
          .catch(() => { list.textContent = '상품을 불러오지 못했습니다.' })
      </script>
    </html>
  init.sh: |
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
    \\getenv api_password PGRST_PASSWORD
    CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD :'api_password';
    CREATE ROLE web_reader NOLOGIN;
    GRANT web_reader TO authenticator;
    CREATE TABLE public.items (name text PRIMARY KEY);
    INSERT INTO public.items VALUES ('Notebook'), ('Pencil');
    GRANT USAGE ON SCHEMA public TO web_reader;
    GRANT SELECT ON public.items TO web_reader;
    SQL`)

const proxy = manifest('nginx-config', 'v1', 'ConfigMap', 'nginx-config', `data:
  default.conf: |
    server {
      listen 80;
      location = /healthz { return 200; }
      location /api/ { proxy_pass http://backend:3000/; }
      location / { proxy_pass http://frontend:80; }
    }`)

const service = (name: string, port: number, { headless, workload = name }: { headless?: boolean; workload?: string } = {}) =>
  manifest(`${name}-svc`, 'v1', 'Service', name, `spec:
${headless ? '  clusterIP: None\n' : ''}  selector:
    app: ${workload}
  ports:
    - port: ${port}
      targetPort: ${port}`)

export const WEB_DB_STATEFULSET = manifest('db', 'apps/v1', 'StatefulSet', 'db', `spec:
  serviceName: db
  replicas: 1
  selector:
    matchLabels:
      app: db
  template:
    metadata:
      labels:
        app: db
    spec:
      containers:
        - name: postgres
          image: postgres:16-alpine
          ports:
            - containerPort: 5432
          envFrom:
            - secretRef:
                name: db-auth
          env:
            - name: POSTGRES_DB
              value: webdemo
            - name: PGDATA
              value: /var/lib/postgresql/data/pgdata
          readinessProbe:
            exec:
              command: [pg_isready, -h, "127.0.0.1", -U, postgres, -d, webdemo]
          volumeMounts:
            - name: data
              mountPath: /var/lib/postgresql/data
            - name: init
              mountPath: /docker-entrypoint-initdb.d
              readOnly: true
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: db-data
        - name: init
          configMap:
            name: web-content
            items:
              - key: init.sh
                path: init.sh`)

const deployment = (name: string, podSpec: string) => manifest(name, 'apps/v1', 'Deployment', name, `spec:
  replicas: 1
  selector:
    matchLabels:
      app: ${name}
  template:
    metadata:
      labels:
        app: ${name}
    spec:
${podSpec}`)

const backend = deployment('backend', `      containers:
        - name: postgrest
          image: postgrest/postgrest:v12.2.12
          ports:
            - containerPort: 3000
          env:
            - name: PGRST_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: db-auth
                  key: PGRST_PASSWORD
            - name: PGRST_DB_URI
              value: postgresql://authenticator:$(PGRST_PASSWORD)@db-client:5432/webdemo
            - name: PGRST_DB_ANON_ROLE
              value: web_reader
            - name: PGRST_DB_SCHEMAS
              value: public
          readinessProbe:
            httpGet:
              path: /items?limit=0
              port: 3000`)

const nginxWorkload = (name: string, configName: string, key: string, mountPath: string, probePath: string) =>
  deployment(name, `      containers:
        - name: ${name}
          image: nginx:alpine
          ports:
            - containerPort: 80
          readinessProbe:
            httpGet:
              path: ${probePath}
              port: 80
          volumeMounts:
            - name: config
              mountPath: ${mountPath}
              subPath: ${key}
              readOnly: true
      volumes:
        - name: config
          configMap:
            name: ${configName}
            items:
              - key: ${key}
                path: ${key}`)

const frontend = nginxWorkload('frontend', 'web-content', 'index.html', '/usr/share/nginx/html/index.html', '/')
const nginx = nginxWorkload('nginx', 'nginx-config', 'default.conf', '/etc/nginx/conf.d/default.conf', '/healthz')
const ingress = manifest('entry', 'networking.k8s.io/v1', 'Ingress', 'web', `spec:
  ingressClassName: traefik
  rules:
    - host: ${origin}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: nginx
                port:
                  number: 80`)

const foundation = [WEB_DB_SECRET, WEB_DB_CLAIM, content]
const database = [...foundation, service('db', 5432, { headless: true }), service('db-client', 5432, { workload: 'db' }), WEB_DB_STATEFULSET]
const application = [...database, service('backend', 3000), backend, service('frontend', 80), frontend]
const complete = [...application, proxy, service('nginx', 80), nginx, ingress]

const positions: Record<string, ClusterNode['position']> = {
  'm-entry': [-7.1, 0.7, 0.5],
  'm-db-client-svc': [-4.6, 0.6, 4.85],
  'slice-db-client-svc': [-2.35, 0.4, 5.7],
  'm-db-auth': [3.65, 0.6, -6.6],
  'm-db-data': [7.1, 0.6, -6.6],
  'm-web-content': [0, 0.6, -6.6],
  'm-nginx-config': [-3.65, 0.6, -6.6],
}
const rows = [
  { name: 'nginx', z: -3.25 },
  { name: 'frontend', z: -0.55 },
  { name: 'backend', z: 2.15 },
  { name: 'db', z: 4.85 },
]
for (const { name, z } of rows) {
  positions[`m-${name}-svc`] = [-4.6, 0.6, z]
  positions[`slice-${name}-svc`] = [-2.35, 0.4, z + 0.85]
  positions[`m-${name}`] = [-0.35, 0.9, z]
  positions[`rs-${name}`] = [2.25, 0.7, z]
  positions[`pod-${name}-0`] = [5.75, 0.5, z]
}
positions['m-db-svc'] = [1.75, 0.6, 4.3]
positions['slice-db-svc'] = [3.5, 0.4, 5.7]

function buildStep(
  manifests: ManagedManifest[],
  step: Omit<ScenarioStep, 'nodes' | 'edges' | 'gitOpsStatus'>,
  dbState: 'running' | 'restarting' | 'recovered' = 'running',
): ScenarioStep {
  const dbDown = dbState === 'restarting'
  const topology = reconcileCluster(manifests, {
    loadLevel: 'normal',
    killedPodIds: dbDown ? ['pod-db-0'] : [],
    podGenerations: {},
  })
  return {
    ...step,
    gitOpsStatus: topology.gitOpsStatus,
    edges: topology.edges,
    nodes: topology.nodes.map((node) => ({
      ...node,
      position: positions[node.id] ?? node.position,
      ...(dbState === 'recovered' && node.id === 'pod-db-0' ? {
        summary: '새 db-0 Pod가 같은 db-data PVC를 다시 연결했습니다.',
      } : {}),
    })),
  }
}

export const WEB_SERVICE_SCENARIO: Scenario = {
  id: WEB_SERVICE_SCENARIO_ID,
  title: '웹 서비스 구축',
  subtitle: 'PostgreSQL · 백엔드 API · 프런트엔드 · Nginx를 배포하고 요청과 데이터가 이어지는 경로를 확인합니다.',
  badge: 'Web Stack',
  category: 'Release',
  difficulty: 'Intermediate',
  steps: [
    buildStep(foundation, {
      id: 'prepare',
      title: '설정, 자격 증명, 스토리지 준비',
      description: 'ConfigMap은 초기 SQL과 프런트엔드 파일을 제공합니다. Secret에는 DB와 API의 실습용 자격 증명을 넣고, PVC에서 DB 저장 공간 1Gi를 요청합니다.',
      highlightNote: '이 재생에서는 PVC가 이미 Bound입니다. k3d의 기본 local-path StorageClass는 WaitForFirstConsumer를 쓰므로, 로컬에서는 다음 단계(db-0 생성)에서 PVC가 Bound됩니다.',
      labSection: 'web-stack',
      command: `${LAB_KUBECTL} create namespace demo-prod --dry-run=client -o yaml | ${LAB_KUBECTL} apply -f - &&\n${LAB_KUBECTL} apply -f lab/gitops/experiments/web-stack/01-foundation.yaml &&\n${LAB_PROD} get configmap,secret,pvc`,
      eventLog: ['10:00:00 secret/db-auth created', '10:00:01 configmap/web-content created', '10:00:02 persistentvolumeclaim/db-data Bound'],
    }),
    buildStep(database, {
      id: 'database',
      title: 'PostgreSQL 기동',
      description: 'StatefulSet이 db-0을 만들고 db-data PVC를 마운트합니다. Headless Service db는 db-0의 DNS 이름을 제공하고, ClusterIP Service db-client는 백엔드가 접속할 고정 주소를 제공합니다.',
      labSection: 'web-stack',
      command: `${LAB_KUBECTL} apply -f lab/gitops/experiments/web-stack/02-database.yaml &&\n${LAB_PROD} rollout status statefulset/db --timeout=180s &&\n${LAB_PROD} get statefulset/db,pod/db-0,svc/db,svc/db-client,pvc/db-data`,
      eventLog: ['10:00:11 statefulset/db created pod/db-0', '10:00:13 pod/db-0: mounted db-data', '10:00:20 pod/db-0: PostgreSQL Ready'],
    }),
    buildStep(application, {
      id: 'application',
      title: '백엔드 API와 프런트엔드 기동',
      description: 'PostgREST 백엔드는 Secret의 비밀번호로 db-client:5432에 접속해 상품 API를 제공합니다. 프런트엔드는 HTML을 서빙하고 브라우저에서 같은 호스트의 /api/items를 요청합니다.',
      highlightNote: '브라우저(프런트 JS)는 클러스터 밖에 있어 내부 주소(backend:3000)를 직접 부르지 못하고 /api/items로 요청합니다. 반면 클러스터 내부의 Nginx와 백엔드 Pod는 Docker 네트워크처럼 K8s Service 이름(backend:3000, db-client:5432)으로 통신합니다.',
      labSection: 'web-stack',
      command: `${LAB_KUBECTL} apply -f lab/gitops/experiments/web-stack/03-application.yaml &&\n${LAB_PROD} rollout status deployment/backend deployment/frontend --timeout=120s &&\n${LAB_PROD} get deploy/backend,deploy/frontend,svc/backend,svc/frontend`,
      eventLog: ['10:00:31 deployment/backend Available', '10:00:34 deployment/frontend Available', '10:00:35 service/backend: GET /items returns PostgreSQL rows'],
    }),
    buildStep(complete, {
      id: 'edge',
      requestPaths: ['/', '/api/items'],
      title: 'Nginx로 웹과 API 공개',
      description: 'Ingress가 web.localhost 요청을 Nginx로 보냅니다. Nginx는 /를 프런트엔드에 전달하고, /api/items는 /items로 바꿔 백엔드에 전달합니다.',
      highlightNote: 'k3d에서는 Traefik이 Ingress Controller(외부 진입 문지기)로 동작합니다. 단순 도메인 라우팅만이라면 별도 Nginx Pod 없이 Ingress Controller 하나로 충분하지만, 여기서는 경로 리라이트(/api/items → /items)와 앱 프록시 역할을 분리해 보기 위해 Nginx Deployment를 함께 두었습니다.',
      labSection: 'web-stack',
      command: `${LAB_KUBECTL} apply -f lab/gitops/experiments/web-stack/04-edge.yaml &&\n${LAB_PROD} rollout status deployment/nginx --timeout=120s &&\n${LAB_WEB_API_REQUEST}`,
      eventLog: ['10:00:45 ingress/web: web.localhost → service/nginx:80', '10:00:46 nginx: GET / → frontend:80', '10:00:47 nginx: GET /api/items → backend:3000/items → db-client:5432 · HTTP 200'],
    }),
    buildStep(complete, {
      id: 'restart',
      requestPaths: ['/', '/api/items'],
      title: 'DB Pod 교체 중 요청 흐름',
      description: 'db-0을 지우면 StatefulSet이 같은 이름의 Pod를 다시 만듭니다. 이 재생에서는 DB 장애가 readiness 실패 기준을 넘겨 backend EndpointSlice의 Ready 대상이 0개가 됩니다. 프런트엔드 HTML은 계속 제공됩니다.',
      labSection: 'web-stack',
      command: `${LAB_PROD} delete pod db-0 --wait=false &&\n${LAB_PROD} get pods,endpointslice -l kubernetes.io/service-name=backend`,
      eventLog: ['10:01:00 pod/db-0 terminating', '10:01:01 service/db: 0 Ready endpoints', '10:01:02 backend readiness probe failed · GET / still available'],
    }, 'restarting'),
    buildStep(complete, {
      id: 'recovered',
      requestPaths: ['/', '/api/items'],
      title: '같은 볼륨으로 DB와 API 복구',
      description: '새 db-0이 기존 db-data PVC를 마운트하고 PostgreSQL을 시작합니다. 백엔드가 db-client로 재연결하고 readiness 검사를 통과하면 API에서 기존 상품을 다시 조회할 수 있습니다.',
      labSection: 'web-stack',
      command: `${LAB_PROD} rollout status statefulset/db --timeout=180s &&\n${LAB_PROD} rollout status deployment/backend --timeout=120s &&\n${LAB_WEB_API_REQUEST}`,
      eventLog: ['10:01:09 statefulset/db recreated pod/db-0', '10:01:11 pod/db-0: mounted existing claim db-data', '10:01:15 GET /api/items · HTTP 200 (existing rows)'],
    }, 'recovered'),
  ],
}
