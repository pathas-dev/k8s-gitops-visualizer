import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getYamlFields } from '../src/data/yamlFieldHelp.ts'

test('uses the YAML key path and current value in each document', () => {
  const docs = 'kind: Deployment\nspec:\n  replicas: 0 # scale to zero\n---\nkind: Service\nspec: {type: NodePort}'
  const fields = getYamlFields(docs).flat()
  assert.match(fields.find((field) => field.path === 'spec.replicas').description, /모두 내려둡니다/)
  assert.match(fields.find((field) => field.path === 'spec.type').description, /각 노드/)
})

test('tracks exact key boundaries in JSON and nested lists', () => {
  const source = '{"kind":"Service","spec":{"ports":[{"targetPort":"http","port":80}]}}'
  const field = getYamlFields(source)[0].find((field) => field.path === 'spec.ports[].targetPort')
  assert.equal(source.slice(field.start, field.end), '"targetPort"')
  assert.equal(field.value, '"http"')
  assert.match(field.description, /이름/)
})

test('ignores block scalar content, comments, unknown keys, and malformed YAML', () => {
  const source = 'kind: ConfigMap\ndata:\n  setting: |\n    port: 80\n# kind: Pod\nconstructor: value'
  const fields = getYamlFields(source).flat()
  assert.deepEqual(fields.map((field) => field.path), ['kind', 'data', 'data.setting'])
  assert.deepEqual(getYamlFields('metadata: [ unterminated'), [])
})
