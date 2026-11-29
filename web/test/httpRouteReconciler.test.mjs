import assert from 'node:assert/strict'
import { test } from 'node:test'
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
