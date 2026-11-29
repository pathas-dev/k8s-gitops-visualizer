import guideUrl from '../../../lab/README.md?url'
import { buildZip } from './zipBuilder'

const files = import.meta.glob<string>(
  [
    '../../../lab/README.md',
    '../../../lab/cluster/k3d-config.yaml',
    '../../../lab/scripts/{install-tools.sh,cluster-up.sh,gitops-up.sh,cluster-down.sh,export-snapshot.mjs}',
    '../../../lab/gitops/base/{deployment,ingress,kustomization,service}.yaml',
    '../../../lab/gitops/overlays/preview/{kustomization,patch-ingress}.yaml',
    '../../../lab/gitops/overlays/prod/{kustomization,patch-replicas}.yaml',
    '../../../lab/gitops/argocd/application-prod.yaml',
    '../../../lab/gitops/local-git/git-server.yaml',
    '../../../lab/gitops/experiments/hpa.yaml',
    '../../../lab/gitops/experiments/config-fault/{configmap-good,configmap-bad,deployment}.yaml',
    '../../../lab/gitops/experiments/canary/{canary-10,canary-50,canary-100}.yaml',
    '../../../lab/gitops/experiments/web-stack/{01-foundation,02-database,03-application,04-edge}.yaml',
  ],
  { query: '?raw', import: 'default', eager: true },
)

export const LAB_FILES = Object.fromEntries(
  Object.entries(files).map(([source, content]) => [source.slice('../../../'.length), content]),
)

const writeFiles = Object.entries(LAB_FILES).map(([path, content], index) => {
  const delimiter = `K8S_LAB_FILE_${index}`
  return `cat > '${path}' <<'${delimiter}'\n${content}${content.endsWith('\n') ? '' : '\n'}${delimiter}`
})

export const LAB_CREATE_FILES = [
  'mkdir -p "$HOME/k8s-gitops-lab" &&',
  'cd "$HOME/k8s-gitops-lab" &&',
  `bash <<'K8S_LAB_FILES' && printf '실습 폴더: %s\\n' "$PWD"`,
  'set -eu',
  'mkdir -p lab/cluster lab/scripts lab/gitops/{base,argocd,local-git,overlays/{prod,preview},experiments/{config-fault,canary,web-stack}}',
  ...writeFiles,
  'chmod +x lab/scripts/*.sh',
  'K8S_LAB_FILES',
].join('\n') + '\n'

export const LAB_GUIDE_URL = guideUrl

export function buildLabZipBytes(): Uint8Array<ArrayBuffer> {
  const entries = Object.entries(LAB_FILES)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, content]) => ({
      path: `k8s-gitops-lab/${path}`,
      content,
      executable: path.endsWith('.sh'),
    }))
  return buildZip(entries)
}

export function downloadLabZip() {
  const bytes = buildLabZipBytes()
  const blob = new Blob([bytes], { type: 'application/zip' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'k8s-gitops-lab.zip'
  link.click()
  URL.revokeObjectURL(url)
}
