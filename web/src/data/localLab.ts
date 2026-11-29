export const LAB_CONTEXT = 'k3d-k8s-gitops-lab'
export const LAB_KUBECTL = `kubectl --context ${LAB_CONTEXT}`
export const LAB_PROD = `${LAB_KUBECTL} -n demo-prod`

export const LAB_LOCAL_GIT_IN_CLUSTER = 'http://git-server.local-git.svc.cluster.local/git/demo-gitops.git'
export const LAB_LOCAL_GIT_HOST = 'http://127.0.0.1:30080/git/demo-gitops.git'
export const LAB_GIT_WORK_DIR = '$HOME/k8s-gitops-repo'

export const LAB_IMAGE = 'traefik/whoami:v1.10'
export const LAB_NEXT_IMAGE = 'traefik/whoami:v1.11.0'
export const LAB_BROKEN_IMAGE = 'traefik/whoami:broken-tag'
export const LAB_DOCKER_CHECK = "docker info --format 'Docker Server {{.ServerVersion}}'"

export const LAB_TOOL_CHECK = [
  LAB_DOCKER_CHECK,
  'kubectl version --client',
  'if command -v k3d >/dev/null 2>&1; then k3d version; else brew --version; fi',
  'git --version',
].join('\n')

function localRequest(host: 'prod.localhost' | 'preview.localhost' | 'web.localhost' | 'canary.localhost', path = '/') {
  return `curl -fsS --max-time 5 --retry 8 --retry-all-errors --retry-delay 1 --retry-max-time 12 --resolve ${host}:80:127.0.0.1 http://${host}${path}`
}

export const LAB_REQUEST = localRequest('prod.localhost')
export const LAB_REQUEST_MULTI = [
  'for i in 1 2 3 4; do',
  '  curl -fsS --resolve prod.localhost:80:127.0.0.1 http://prod.localhost/ | grep \'^Hostname:\'',
  'done',
].join('\n')
export const LAB_PREVIEW_REQUEST = localRequest('preview.localhost')
export const LAB_WEB_API_REQUEST = localRequest('web.localhost', '/api/items')
export const LAB_CANARY_REQUEST = [
  'for i in 1 2 3 4 5 6 7 8 9 10; do',
  '  curl -fsS --resolve canary.localhost:80:127.0.0.1 http://canary.localhost/ | grep \'^Name:\'',
  'done',
].join('\n')
export const LAB_WINDOWS_REQUEST = LAB_REQUEST.replace(/^curl /, 'curl.exe ')
export const LAB_WINDOWS_PREVIEW_REQUEST = LAB_PREVIEW_REQUEST.replace(/^curl /, 'curl.exe ')

export const LAB_CLUSTER_UP = [
  './lab/scripts/install-tools.sh',
  './lab/scripts/cluster-up.sh',
].join(' &&\n')
export const LAB_CHECK_NODES = `${LAB_KUBECTL} get nodes`

export const LAB_ROLLOUT = `${LAB_PROD} rollout status deployment/demo-web --timeout=120s`
export const LAB_DEPLOY = [
  `${LAB_KUBECTL} create namespace demo-prod --dry-run=client -o yaml | ${LAB_KUBECTL} apply -f -`,
  `${LAB_KUBECTL} apply -k lab/gitops/overlays/prod`,
  LAB_ROLLOUT,
  `${LAB_PROD} get all,ingress`,
].join(' &&\n')

export const LAB_DELETE_POD = `pod="$(${LAB_PROD} get pods -l app=demo-web -o jsonpath='{.items[0].metadata.name}')" &&
test -n "$pod" &&
${LAB_PROD} delete pod "$pod"`

export function labSetPatchReplicas(replicas: number) {
  return [
    "cat <<'EOF' > lab/gitops/overlays/prod/patch-replicas.yaml",
    'apiVersion: apps/v1',
    'kind: Deployment',
    'metadata:',
    '  name: demo-web',
    'spec:',
    `  replicas: ${replicas}`,
    'EOF',
    `${LAB_KUBECTL} apply -k lab/gitops/overlays/prod`,
    LAB_ROLLOUT,
    `${LAB_PROD} get deployment demo-web`,
  ].join('\n')
}

export const LAB_SCALE_YAML_TO_3 = labSetPatchReplicas(3)
export const LAB_SCALE_YAML_TO_2 = labSetPatchReplicas(2)

export const LAB_GITOPS_UP = './lab/scripts/gitops-up.sh'
export const LAB_SYNC_STATUS = `${LAB_KUBECTL} -n argocd get application demo-prod`
export const LAB_SYNC_REFRESH = `${LAB_KUBECTL} -n argocd annotate application demo-prod argocd.argoproj.io/refresh=hard --overwrite`
export const LAB_APPLY_ARGO_APP = [
  `${LAB_KUBECTL} apply -f lab/gitops/argocd/application-prod.yaml`,
  `${LAB_SYNC_STATUS} -w`,
].join(' &&\n')

export const LAB_SCALE_DRIFT = `${LAB_PROD} scale deployment/demo-web --replicas=4`
export const LAB_DELETE_ARGO_APP = `${LAB_KUBECTL} -n argocd delete application demo-prod --ignore-not-found`

export const LAB_GIT_CLONE_AND_PUSH_3 = [
  `rm -rf "${LAB_GIT_WORK_DIR}"`,
  `git clone ${LAB_LOCAL_GIT_HOST} "${LAB_GIT_WORK_DIR}"`,
  `cat <<'EOF' > "${LAB_GIT_WORK_DIR}/lab/gitops/overlays/prod/patch-replicas.yaml"`,
  'apiVersion: apps/v1',
  'kind: Deployment',
  'metadata:',
  '  name: demo-web',
  'spec:',
  '  replicas: 3',
  'EOF',
  `git -C "${LAB_GIT_WORK_DIR}" add lab/gitops/overlays/prod/patch-replicas.yaml`,
  `git -C "${LAB_GIT_WORK_DIR}" -c user.name="Lab Learner" -c user.email="learner@lab.local" commit -m "Scale demo-web to 3 replicas"`,
  `git -C "${LAB_GIT_WORK_DIR}" push origin main`,
].join('\n')

export const LAB_GIT_REVERT_SCALE = [
  `git -C "${LAB_GIT_WORK_DIR}" -c user.name="Lab Learner" -c user.email="learner@lab.local" revert HEAD --no-edit`,
  `git -C "${LAB_GIT_WORK_DIR}" push origin main`,
].join(' &&\n')

export const LAB_ARGO_PASSWORD = `${LAB_KUBECTL} -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d; echo`
export const LAB_ARGO_PORT_FORWARD = `${LAB_KUBECTL} -n argocd port-forward svc/argocd-server 8080:443`

export const LAB_IMAGE_STATUS = `${LAB_PROD} get pods -l app=demo-web -o custom-columns='POD:.metadata.name,IMAGE:.spec.containers[0].image,DELETING:.metadata.deletionTimestamp'`

export function labImageRollout(image: string) {
  return [
    `${LAB_PROD} set image deployment/demo-web web=${image}`,
    LAB_ROLLOUT,
    LAB_IMAGE_STATUS,
  ].join(' &&\n')
}

export const LAB_SNAPSHOT_EXPORT = `node lab/scripts/export-snapshot.mjs --context ${LAB_CONTEXT} --namespace demo-prod --out lab/snapshots/live-prod.json`
export const LAB_CLUSTER_DOWN = './lab/scripts/cluster-down.sh'
