export const LAB_EXAMPLE_GIT_REPO = 'https://example.com/team/gitops.git'
export const LAB_KUBECTL = 'kubectl --context k3d-k8s-gitops-lab'
export const LAB_PROD = `${LAB_KUBECTL} -n demo-prod`
function localRequest(environment: 'prod' | 'preview') {
  const host = `${environment}.localhost`
  return `curl -fsS --max-time 5 --retry 8 --retry-all-errors --retry-delay 1 --retry-max-time 12 --resolve ${host}:80:127.0.0.1 http://${host}/`
}

export const LAB_REQUEST = localRequest('prod')
export const LAB_PREVIEW_REQUEST = localRequest('preview')
export const LAB_WINDOWS_REQUEST = LAB_REQUEST.replace(/^curl /, 'curl.exe ')
export const LAB_WINDOWS_PREVIEW_REQUEST = LAB_PREVIEW_REQUEST.replace(/^curl /, 'curl.exe ')
export const LAB_IMAGE = 'traefik/whoami:v1.10'
export const LAB_NEXT_IMAGE = 'traefik/whoami:v1.11.0'
export const LAB_DOCKER_CHECK = "docker info --format 'Docker Server {{.ServerVersion}}'"

export const LAB_PREFLIGHT = [
  'if command -v k3d >/dev/null 2>&1; then k3d version; else brew --version; fi',
  LAB_DOCKER_CHECK,
  'kubectl version --client',
  'curl --version',
].join('\n')

export const LAB_BOOTSTRAP = [
  './lab/scripts/install-tools.sh',
  './lab/scripts/cluster-up.sh',
  `${LAB_KUBECTL} get nodes`,
].join(' &&\n')

export const LAB_ROLLOUT = `${LAB_PROD} rollout status deployment/demo-web --timeout=120s`
export const LAB_DEPLOY = [
  `${LAB_KUBECTL} create namespace demo-prod --dry-run=client -o yaml | ${LAB_KUBECTL} apply -f -`,
  `${LAB_KUBECTL} apply -k lab/gitops/overlays/prod`,
  LAB_ROLLOUT,
].join(' &&\n')

export const LAB_DELETE_POD = `pod="$(${LAB_PROD} get pods -l app=demo-web -o jsonpath='{.items[0].metadata.name}')" &&
test -n "$pod" &&
${LAB_PROD} delete pod "$pod"`

export const LAB_SYNC_STATUS = `${LAB_KUBECTL} -n argocd get application demo-prod`
export const LAB_SCALE_DRIFT = `${LAB_PROD} scale deployment/demo-web --replicas=4`

export const LAB_IMAGE_STATUS = `${LAB_PROD} get pods -l app=demo-web -o custom-columns='POD:.metadata.name,IMAGE:.spec.containers[0].image,DELETING:.metadata.deletionTimestamp'`

export function labImageRollout(image: typeof LAB_IMAGE | typeof LAB_NEXT_IMAGE) {
  return [
    `${LAB_PROD} set image deployment/demo-web web=${image}`,
    LAB_ROLLOUT,
    LAB_IMAGE_STATUS,
  ].join(' &&\n')
}
