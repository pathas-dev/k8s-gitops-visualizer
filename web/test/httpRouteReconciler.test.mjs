import assert from 'node:assert/strict'
import { test } from 'node:test'
import { load } from 'js-yaml'
import { SCENARIOS } from '../src/data/scenarios.ts'
import { reconcileCluster, simulateCurlRequest } from '../src/engine/k8sReconciler.ts'

test('preserves the canary HTTPRoute and routes requests by backend weight', (t) => {
  const scenario = SCENARIOS.find(({ id }) => id === 'canary-release')
  const manifests = scenario.steps[1].nodes
    .filter(({ kind }) => ['ingress', 'service', 'deployment'].includes(kind))
    .map(({ id, yaml }) => ({ id, yaml }))
  const state = reconcileCluster(manifests, { loadLevel: 'normal', killedPodIds: [], podGenerations: {} })
  const route = state.nodes.find(({ apiKind }) => apiKind === 'HTTPRoute')
  assert.ok(route)
  assert.deepEqual(state.diagnostics, [])
  assert.deepEqual(state.edges.filter(({ from }) => from === route.id).map(({ weight }) => weight), [90, 10])

  const roll = t.mock.method(Math, 'random', () => 0.89)
  assert.ok(simulateCurlRequest(manifests, state).hops.includes('demo-web-stable'))
  roll.mock.mockImplementation(() => 0.90)
  assert.ok(simulateCurlRequest(manifests, state).hops.includes('demo-web-canary'))
})

test('keeps the canary replay routes and Pod labels consistent with the displayed backends', () => {
  const scenario = SCENARIOS.find(({ id }) => id === 'canary-release')
  const expectedWeights = [[100], [90, 10], [50, 50], [100]]

  for (const [index, { nodes, edges }] of scenario.steps.entries()) {
    const route = nodes.find(({ apiKind }) => apiKind === 'HTTPRoute')
    const backends = load(route.yaml).spec.rules[0].backendRefs
    assert.deepEqual(backends.map(({ weight }) => weight), expectedWeights[index])

    for (const { name } of backends) {
      const service = nodes.find((node) => node.kind === 'service' && node.name === name)
      assert.ok(service)
      const { selector } = load(service.yaml).spec
      const targets = edges.filter(({ from, kind, active }) => from === service.id && kind === 'traffic' && active)
      assert.ok(targets.length > 0)
      for (const { to } of targets) {
        const pod = nodes.find(({ id }) => id === to)
        const { metadata, status } = load(pod.yaml)
        assert.equal(metadata.labels.app, selector.app)
        assert.ok(status.conditions.some(({ type, status }) => type === 'Ready' && status === 'True'))
      }
    }
  }
})
