import guideUrl from '../../../lab/README.md?url'

const files = import.meta.glob<string>(
  [
    '../../../lab/README.md',
    '../../../lab/cluster/k3d-config.yaml',
    '../../../lab/scripts/{install-tools.sh,cluster-up.sh,cluster-down.sh,export-snapshot.mjs}',
    '../../../lab/gitops/base/{deployment,ingress,kustomization,service}.yaml',
    '../../../lab/gitops/overlays/preview/{kustomization,patch-ingress}.yaml',
    '../../../lab/gitops/overlays/prod/{kustomization,patch-replicas}.yaml',
    '../../../lab/gitops/argocd/application-prod.yaml',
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
  'lab_dir="$(mktemp -d "$HOME/k8s-gitops-lab.XXXXXX")" &&',
  'cd "$lab_dir" &&',
  `bash <<'K8S_LAB_FILES' && printf '실습 폴더: %s\\n' "$PWD"`,
  'set -eu',
  'mkdir -p lab/cluster lab/scripts lab/gitops/{base,argocd,overlays/{prod,preview}}',
  ...writeFiles,
  'chmod +x lab/scripts/*.sh',
  'K8S_LAB_FILES',
].join('\n') + '\n'

export const LAB_GUIDE_URL = guideUrl
