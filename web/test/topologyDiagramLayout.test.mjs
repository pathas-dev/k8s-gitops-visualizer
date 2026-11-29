import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SCENARIOS } from '../src/data/scenarios.ts'
import {
  DIAGRAM_NODE_HEIGHT,
  DIAGRAM_NODE_WIDTH,
  layoutTopologyDiagram,
} from '../src/engine/topologyDiagramLayout.ts'

function assertClearRoutes(nodes, edges, label) {
  const { positions, routes } = layoutTopologyDiagram(nodes, edges)
  assert.equal(routes.length, edges.length, label)

  const occupied = new Map()
  for (const { edge, points } of routes) {
    for (let index = 1; index < points.length; index++) {
      const [fromX, fromY] = points[index - 1]
      const [toX, toY] = points[index]
      const vertical = fromX === toX
      assert.ok(vertical || fromY === toY, label)
      const axis = vertical ? fromX : fromY
      const [start, end] = (vertical ? [fromY, toY] : [fromX, toX]).sort((a, b) => a - b)
      if (start === end) continue

      for (const [id, { x, y }] of positions) {
        const [left, top] = vertical ? [y, x] : [x, y]
        const [width, height] = vertical ? [DIAGRAM_NODE_HEIGHT, DIAGRAM_NODE_WIDTH] : [DIAGRAM_NODE_WIDTH, DIAGRAM_NODE_HEIGHT]
        assert.ok(
          axis <= top || axis >= top + height || end <= left || start >= left + width,
          `${label} / ${edge.id} crosses ${id}`,
        )
      }

      const channel = `${vertical ? 'vertical' : 'horizontal'}:${axis}`
      const spans = occupied.get(channel) ?? []
      for (const span of spans) {
        assert.ok(span.id === edge.id || span.end <= start || end <= span.start, `${label} / ${edge.id} overlaps ${span.id}`)
      }
      spans.push({ start, end, id: edge.id })
      occupied.set(channel, spans)
    }
  }
}

test('routes every built-in scenario edge around nodes and off shared segments', () => {
  for (const scenario of SCENARIOS) {
    for (const { id, nodes, edges } of scenario.steps) {
      assertClearRoutes(nodes, edges, `${scenario.id}/${id}`)
    }
  }
})

test('routes parallel edges, self-links and links spanning nodes on the same row', () => {
  const seed = SCENARIOS[0].steps[0].nodes[0]
  const nodes = ['left', 'middle', 'right'].map((id) => ({ ...seed, id, kind: 'service' }))
  const edges = [
    { id: 'forward', from: 'left', to: 'right', kind: 'traffic' },
    { id: 'forward-reference', from: 'left', to: 'right', kind: 'reference' },
    { id: 'reverse', from: 'right', to: 'left', kind: 'traffic' },
    { id: 'self', from: 'middle', to: 'middle', kind: 'reference' },
  ]
  assertClearRoutes(nodes, edges, 'same row')
})
