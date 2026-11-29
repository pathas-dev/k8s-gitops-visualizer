import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { test } from 'node:test'
import { loadAll } from 'js-yaml'
import { LAB_GIT_CLONE_AND_PUSH_3, LAB_GIT_REVERT_SCALE } from '../src/data/localLab.ts'
import { MANIFEST_GUIDE_ITEMS } from '../src/data/manifestGuide.ts'
import { SCENARIOS } from '../src/data/scenarios.ts'
import { buildZip } from '../src/data/zipBuilder.ts'
import { buildStarterTemplate, exportMultiDocumentYaml } from '../src/engine/k8sReconciler.ts'

const REPO_ROOT = resolve(import.meta.dirname, '..', '..')

function walkFiles(dir) {
  const results = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) results.push(...walkFiles(full))
    else results.push(full)
  }
  return results
}

test('parses every YAML manifest under lab/ without syntax errors', () => {
  const yamlFiles = walkFiles(join(REPO_ROOT, 'lab')).filter((file) => file.endsWith('.yaml'))
  assert.ok(yamlFiles.length >= 15)
  for (const file of yamlFiles) {
    const docs = loadAll(readFileSync(file, 'utf8')).filter(Boolean)
    assert.ok(docs.length > 0, `${file} should contain at least one YAML document`)
  }
})

test('every scenario step command uses the k3d context and references existing lab files', () => {
  for (const scenario of SCENARIOS) {
    for (const step of scenario.steps) {
      assert.ok(step.command && step.command.trim().length > 0, `${scenario.id}/${step.id} missing command`)
      for (const line of step.command.split('\n')) {
        if (/\bkubectl\b/.test(line)) {
          assert.match(line, /--context k3d-k8s-gitops-lab/, `${scenario.id}/${step.id}: ${line}`)
        }
      }
      const labPaths = step.command.match(/lab\/[A-Za-z0-9_./-]+/g) ?? []
      for (const rel of labPaths) {
        assert.ok(existsSync(join(REPO_ROOT, rel)), `${scenario.id}/${step.id} references missing ${rel}`)
      }
    }
  }
})

test('removes unreachable demo images, fake Git repos, and missing CLI commands', () => {
  const templates = [
    ...buildStarterTemplate('basic-web'),
    ...buildStarterTemplate('hpa-stack'),
    ...buildStarterTemplate('canary-dual'),
  ]
  const corpus = [
    ...SCENARIOS.flatMap((s) =>
      s.steps.flatMap((st) => [st.command ?? '', ...st.nodes.map((n) => n.yaml)]),
    ),
    ...templates.map((m) => m.yaml),
    ...MANIFEST_GUIDE_ITEMS.map((item) => item.yaml),
  ].join('\n')

  for (const forbidden of [
    'ghcr.io/demo/web-echo',
    'example.com/team/gitops.git',
    'argocd app ',
    'hey -z',
    'overlays/canary-10',
    'apply -f configmap-bad.yaml',
  ]) {
    assert.equal(corpus.includes(forbidden), false, `unexpected forbidden reference: ${forbidden}`)
  }
})

test('exportMultiDocumentYaml prepends Namespace manifest for custom namespaces', () => {
  const bundle = exportMultiDocumentYaml(buildStarterTemplate('basic-web'))
  const docs = loadAll(bundle).filter(Boolean)
  assert.ok(docs.some((doc) => doc.kind === 'Namespace' && doc.metadata?.name === 'demo-prod'))
})

test('local Git clone/push/revert commands use git -C without changing working directory', () => {
  const commands = [
    LAB_GIT_CLONE_AND_PUSH_3,
    LAB_GIT_REVERT_SCALE,
    ...SCENARIOS.flatMap((s) => s.steps.map((st) => st.command ?? '')),
  ].join('\n')
  assert.equal(/cd\s+"?\$HOME\/k8s-gitops-repo"?/.test(commands), false)
  assert.match(LAB_GIT_CLONE_AND_PUSH_3, /git -C "\$HOME\/k8s-gitops-repo"/)
  assert.match(LAB_GIT_REVERT_SCALE, /git -C "\$HOME\/k8s-gitops-repo"/)
})

test('buildZip packages the entire lab/ folder with executable shell permissions', () => {
  const labFiles = walkFiles(join(REPO_ROOT, 'lab'))
  const entries = labFiles
    .map((file) => {
      const rel = relative(REPO_ROOT, file).replaceAll('\\', '/')
      return {
        path: `k8s-gitops-lab/${rel}`,
        content: readFileSync(file, 'utf8'),
        executable: rel.endsWith('.sh'),
      }
    })
  const zipBytes = buildZip(entries)
  const dir = mkdtempSync(join(tmpdir(), 'k8s-lab-zip-'))
  try {
    const zipPath = join(dir, 'k8s-gitops-lab.zip')
    writeFileSync(zipPath, zipBytes)
    execFileSync('unzip', ['-t', zipPath], { stdio: 'pipe' })
    const listing = execFileSync('unzip', ['-Z', zipPath], { encoding: 'utf8' })
    assert.match(listing, /-rwxr-xr-x .* k8s-gitops-lab\/lab\/scripts\/cluster-up\.sh/)
    assert.match(listing, /-rwxr-xr-x .* k8s-gitops-lab\/lab\/scripts\/gitops-up\.sh/)
    assert.match(listing, /k8s-gitops-lab\/lab\/cluster\/k3d-config\.yaml/)
    assert.match(listing, /k8s-gitops-lab\/lab\/gitops\/argocd\/application-prod\.yaml/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
