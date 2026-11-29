import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SCENARIOS } from '../src/data/scenarios.ts'
import { buildStarterTemplate, reconcileCluster, replacePod } from '../src/engine/k8sReconciler.ts'
import { getYamlFields } from '../src/data/yamlFieldHelp.ts'
import { traceHttpRequest } from '../src/engine/requestTrace.ts'
import { load } from 'js-yaml'

const scenario = SCENARIOS.find(({ id }) => id === 'web-service')
const runtime = { loadLevel: 'normal', killedPodIds: [], podGenerations: {} }
const [prepare, database, application, edge, restart, recovered] = scenario.steps
const manifests = recovered.nodes
  .filter(({ kind }) => !['pod', 'replicaset', 'endpointslice'].includes(kind))
  .map(({ id, yaml }) => ({ id: id.slice(2), yaml }))

test('replaces only the terminated Deployment Pod', () => {
  const webApp = buildStarterTemplate('basic-web')
  const initial = reconcileCluster(webApp, runtime)
  const [first, second] = initial.nodes.filter(({ kind }) => kind === 'pod')
  const stoppedRuntime = { ...runtime, killedPodIds: [first.id] }
  const stopped = reconcileCluster(webApp, stoppedRuntime)
  assert.equal(stopped.nodes.find(({ id }) => id === first.id).health, 'terminating')
  assert.equal(traceHttpRequest(stopped.nodes, stopped.edges).hops.at(-1), second.name)

  const replaced = reconcileCluster(webApp, replacePod(stoppedRuntime, first.id))
  assert.notEqual(replaced.nodes.find(({ id }) => id === first.id).name, first.name)
  assert.equal(replaced.nodes.find(({ id }) => id === second.id).name, second.name)
})

test('stages the web stack and preserves the database name and claim across replacement', () => {
  assert.ok(prepare.nodes.some(({ kind, metrics }) => kind === 'pvc' && metrics === 'Bound · 1Gi'))
  assert.deepEqual(database.nodes.filter(({ kind }) => kind === 'pod').map(({ name }) => name), ['db-0'])
  assert.equal(application.nodes.filter(({ kind }) => kind === 'pod').length, 3)
  assert.equal(edge.nodes.filter(({ kind }) => kind === 'pod').length, 4)

  for (const step of scenario.steps) {
    const ids = new Set(step.nodes.map(({ id }) => id))
    assert.equal(ids.size, step.nodes.length)
    assert.equal(new Set(step.edges.map(({ id }) => id)).size, step.edges.length)
    assert.ok(step.edges.every(({ from, to }) => ids.has(from) && ids.has(to)))
  }

  assert.equal(restart.nodes.find(({ name }) => name === 'db-0').health, 'terminating')
  assert.equal(restart.edges.find(({ from, to }) => from === 'pod-nginx-0' && to === 'm-frontend-svc').active, true)
  assert.equal(restart.edges.find(({ from, to }) => from === 'pod-nginx-0' && to === 'm-backend-svc').active, false)
  assert.equal(recovered.nodes.find(({ name }) => name === 'db-0').health, 'synced')
  assert.ok(recovered.edges.some(({ from, to, kind }) => from === 'm-db' && to === 'm-db-data' && kind === 'reference'))
  assert.deepEqual(reconcileCluster(manifests, runtime).diagnostics, [])
})

test('shows the endpoint conditions and pinpoints where the API request breaks', () => {
  const findSlice = (step, name) => step.nodes.find((node) => node.kind === 'endpointslice' && node.name === name)
  const conditions = (step, name) => load(findSlice(step, name).yaml).endpoints[0].conditions
  assert.deepEqual(conditions(restart, 'db-slice'), { ready: false, serving: false, terminating: true })
  assert.deepEqual(conditions(restart, 'backend-slice'), { ready: false, serving: false, terminating: false })
  assert.equal(conditions(restart, 'frontend-slice').ready, true)

  const apiBeforeRestart = traceHttpRequest(edge.nodes, edge.edges, '/api/items')
  assert.equal(apiBeforeRestart.statusCode, 200)
  assert.ok(apiBeforeRestart.hops.includes('/api/items → /items'))
  assert.ok(apiBeforeRestart.hops.includes('db-client-slice'))
  assert.equal(apiBeforeRestart.hops.at(-1), 'db-0')
  const apiDuringRestart = traceHttpRequest(restart.nodes, restart.edges, '/api/items')
  assert.equal(apiDuringRestart.statusCode, 502)
  assert.equal(apiDuringRestart.hops.at(-1), 'backend-slice')
  assert.match(apiDuringRestart.detail, /Ready 엔드포인트가 없습니다/)
  assert.equal(traceHttpRequest(restart.nodes, restart.edges, '/').statusCode, 200)
  assert.equal(traceHttpRequest(recovered.nodes, recovered.edges, '/api/items').statusCode, 200)

  const running = reconcileCluster(manifests, { ...runtime, killedPodIds: ['pod-db-0'] })
  assert.equal(traceHttpRequest(running.nodes, running.edges, '/api/items').statusCode, 502)
  assert.ok(getYamlFields(findSlice(restart, 'backend-slice').yaml).flat().some(({ path }) => path === 'endpoints[].conditions.ready'))
})

test('follows changes to the example Nginx config', () => {
  const edited = manifests.map((m) => m.id === 'nginx-config'
    ? { ...m, yaml: m.yaml.replace('http://backend:3000/', 'http://missing-api:3000/') }
    : m)
  const changed = reconcileCluster(edited, runtime)
  assert.match(traceHttpRequest(changed.nodes, changed.edges, '/api/items').detail, /missing-api:3000/)
  assert.equal(traceHttpRequest(changed.nodes, changed.edges).statusCode, 200)
})

test('keeps database and API Pods out of Service endpoints when required references are unavailable', () => {
  const wrongNamespace = manifests.map((m) => m.id === 'db-auth' ? { ...m, yaml: m.yaml.replace('demo-prod', 'demo-other') } : m)
  const missingSecret = reconcileCluster(wrongNamespace, runtime)
  assert.equal(missingSecret.nodes.find(({ id }) => id === 'pod-db-0').metrics, 'CreateContainerConfigError')
  assert.equal(missingSecret.nodes.find(({ id }) => id === 'pod-backend-0').metrics, 'CreateContainerConfigError')
  assert.equal(missingSecret.edges.some(({ from, to }) => from === 'm-db-svc' && to === 'pod-db-0'), false)

  const missingKey = manifests.map((m) => m.id === 'db-auth' ? { ...m, yaml: m.yaml.replace('PGRST_PASSWORD:', 'UNUSED:') } : m)
  const invalidApi = reconcileCluster(missingKey, runtime)
  assert.equal(invalidApi.nodes.find(({ id }) => id === 'pod-backend-0').metrics, 'CreateContainerConfigError')
  assert.equal(invalidApi.edges.find(({ from, to }) => from === 'm-backend' && to === 'm-db-auth').active, false)

  const missingFile = manifests.map((m) => m.id === 'nginx-config' ? { ...m, yaml: m.yaml.replace('default.conf:', 'unused.conf:') } : m)
  const invalidProxy = reconcileCluster(missingFile, runtime)
  assert.equal(invalidProxy.nodes.find(({ id }) => id === 'pod-nginx-0').metrics, 'Pending')

  const unbound = manifests.map((m) => m.id === 'db-data' ? { ...m, yaml: m.yaml + '\nstatus:\n  phase: Pending' } : m)
  const pending = reconcileCluster(unbound, runtime)
  assert.equal(pending.nodes.find(({ id }) => id === 'pod-db-0').metrics, 'Pending')
  assert.equal(pending.edges.find(({ from, to }) => from === 'm-db' && to === 'm-db-data').active, false)
  assert.equal(pending.edges.some(({ from, to }) => from === 'm-db-svc' && to === 'pod-db-0'), false)

  const replacement = reconcileCluster(manifests, { ...runtime, podGenerations: { 'pod-db-0': 1 } })
  assert.equal(replacement.nodes.find(({ id }) => id === 'pod-db-0').name, 'db-0')
  assert.equal(replacement.podToControllerManifestId['pod-db-0'], 'db')
  assert.ok(!replacement.nodes.some(({ id }) => id === 'rs-db'))
})

test('explains StatefulSet volume links and Secret fields in the YAML editor', () => {
  const statefulset = manifests.find(({ id }) => id === 'db').yaml
  const secret = manifests.find(({ id }) => id === 'db-auth').yaml
  assert.ok(getYamlFields(statefulset).flat().some(({ description }) => description.includes('PVC db-data')))
  assert.ok(getYamlFields(secret).flat().some(({ description }) => description.includes('평문')))
})
