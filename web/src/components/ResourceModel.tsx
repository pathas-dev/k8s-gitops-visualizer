import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  BoxGeometry,
  CylinderGeometry,
  Quaternion,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type Group,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { ResourceKind } from '../types/topology'

type Point = [x: number, y: number, z: number]
type Finish = 'body' | 'trim' | 'inset' | 'signal'
type Part = [finish: Finish, geometry: BufferGeometry]

const FINISHES = {
  body: { color: '#414c5b', metalness: 0.48, roughness: 0.39 },
  trim: { color: '#8797a8', metalness: 0.55, roughness: 0.3 },
  inset: { color: '#202732', metalness: 0.22, roughness: 0.54 },
  signal: { color: '#ffffff', metalness: 0.22, roughness: 0.34 },
} satisfies Record<Finish, { color: string; metalness: number; roughness: number }>

function box(size: Point, position: Point, radius = 0, yaw = 0) {
  const geometry = radius
    ? new RoundedBoxGeometry(...size, 2, radius)
    : new BoxGeometry(...size)
  return geometry.rotateY(yaw).translate(...position)
}

function disc(radius: number, height: number, position: Point, sides = 24) {
  return new CylinderGeometry(radius, radius, height, sides).translate(...position)
}

function rail(from: Point, to: Point, width: number, depth = width) {
  const start = new Vector3(...from)
  const end = new Vector3(...to)
  const direction = end.clone().sub(start)
  const geometry = new BoxGeometry(direction.length(), width, depth)
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), direction.normalize())
  return geometry.applyQuaternion(rotation).translate(...start.lerp(end, 0.5).toArray())
}

function machine(parts: Part[]) {
  // Batch by finish at load time so repeated Pods can share geometry and draw in a few passes.
  const finishes = Object.keys(FINISHES) as Finish[]
  return finishes.flatMap((finish) => {
    const chunks = parts
      .filter(([material]) => material === finish)
      .map(([, geometry]) => geometry.index ? geometry.toNonIndexed() : geometry)
    return chunks.length ? [{ finish, geometry: mergeGeometries(chunks) }] : []
  })
}

const GIT = machine([
  ['inset', box([0.99, 0.1, 0.99], [0, -0.34, 0], 0.035, Math.PI / 4)],
  ['trim', box([1.07, 0.1, 1.07], [0, -0.23, 0], 0.03, Math.PI / 4)],
  ['body', box([1.1, 0.31, 1.1], [0, -0.045, 0], 0.07, Math.PI / 4)],
  ['inset', box([0.94, 0.045, 0.94], [0, 0.122, 0], 0.018, Math.PI / 4)],
  ['signal', rail([-0.35, 0.174, 0.02], [0.35, 0.174, 0.02], 0.04, 0.07)],
  ['signal', rail([0, 0.174, 0.02], [0.24, 0.174, -0.31], 0.04, 0.07)],
  ...([[-0.35, 0.02], [0.35, 0.02], [0.24, -0.31]] as const).flatMap(([x, z]): Part[] => [
    ['trim', disc(0.12, 0.055, [x, 0.172, z], 16)],
    ['signal', disc(0.078, 0.04, [x, 0.216, z], 16)],
  ]),
])

const ARGO = machine([
  ['inset', disc(0.66, 0.11, [0, -0.31, 0])],
  ['trim', disc(0.68, 0.055, [0, -0.232, 0])],
  ['body', disc(0.68, 0.11, [0, -0.15, 0])],
  ['inset', disc(0.58, 0.035, [0, -0.082, 0])],
  ['body', box([0.45, 0.32, 0.35], [0, 0.095, 0], 0.045)],
  ...[-0.083, 0.083].map((z): Part => ['trim', box([0.37, 0.077, 0.106], [0, 0.273, z], 0.022)]),
  ['signal', box([0.23, 0.05, 0.035], [0, 0.154, 0.18], 0.012)],
])

const ARGO_ARROWS = machine([0, Math.PI].flatMap((start): Part[] => {
  const sweep = Math.PI * 0.66
  const end = start + sweep
  const point = (a: number, r: number): Point => [Math.cos(a) * r, 0.13, Math.sin(a) * r]
  const tip = point(end + 0.28, 0.55)
  return [
    ['trim', new TorusGeometry(0.55, 0.061, 10, 30, sweep)
      .rotateX(Math.PI / 2).rotateY(-start).translate(0, 0.13, 0)],
    ['signal', rail(point(end - 0.12, 0.41), tip, 0.085, 0.09)],
    ['signal', rail(point(end - 0.12, 0.69), tip, 0.085, 0.09)],
  ]
}))

const INGRESS = machine([
  ['body', box([1.47, 0.14, 1.09], [0, -0.28, 0], 0.044)],
  ['inset', box([0.72, 0.05, 1.21], [0, -0.20, 0], 0.02)],
  ...[-0.53, 0.53].flatMap((x): Part[] => [
    ['trim', box([0.22, 0.83, 0.51], [x, 0.16, 0], 0.038)],
    ['body', box([0.3, 0.51, 0.61], [x, 0.045, 0.015], 0.055)],
    ['signal', box([0.078, 0.35, 0.035], [x, 0.075, 0.326], 0.012)],
  ]),
  ['body', box([1.45, 0.2, 0.67], [0, 0.57, 0], 0.057)],
  ['trim', box([1.27, 0.078, 0.49], [0, 0.68, 0], 0.035)],
  ['inset', box([0.57, 0.08, 0.035], [0, 0.577, 0.337], 0.012)],
  ['signal', rail([0, -0.168, 0.61], [0, -0.168, -0.36], 0.04, 0.077)],
  ['signal', rail([-0.15, -0.168, -0.16], [0, -0.168, -0.4], 0.04, 0.074)],
  ['signal', rail([0.15, -0.168, -0.16], [0, -0.168, -0.4], 0.04, 0.074)],
])

const HTTP_ROUTE = machine([
  ['inset', box([0.54, 0.14, 0.44], [0, -0.28, 0.46], 0.035)],
  ['body', box([0.58, 0.2, 0.47], [0, -0.125, 0.47], 0.038)],
  ['body', rail([0, -0.125, 0.53], [0, -0.125, 0.11], 0.2, 0.3)],
  ['signal', rail([0, -0.002, 0.68], [0, -0.002, 0.11], 0.055, 0.11)],
  ...[-1, 1].flatMap((side): Part[] => {
    const x = side * 0.5
    return [
      ['body', rail([0, -0.125, 0.15], [x, -0.125, -0.29], 0.2, 0.28)],
      ['body', rail([x, -0.125, -0.26], [x, -0.125, -0.59], 0.2, 0.28)],
      ['trim', box([0.38, 0.16, 0.33], [x, -0.09, -0.57], 0.037)],
      ['signal', rail([0, -0.002, 0.12], [x, -0.002, -0.29], 0.055, 0.11)],
      ['signal', rail([x, -0.002, -0.26], [x, -0.002, -0.66], 0.055, 0.11)],
    ]
  }),
  ['trim', disc(0.19, 0.145, [0, 0.045, 0.12], 8)],
  ['signal', disc(0.095, 0.045, [0, 0.137, 0.12], 12)],
])

const SERVICE = machine([
  ['inset', disc(0.47, 0.16, [0, -0.29, 0])],
  ['body', disc(0.39, 0.24, [0, -0.09, 0])],
  ['trim', disc(0.314, 0.075, [0, 0.057, 0])],
  ['inset', disc(0.232, 0.055, [0, 0.109, 0])],
  ['signal', disc(0.153, 0.065, [0, 0.147, 0])],
  ...([[-0.58, -0.27], [0, -0.6], [0.58, -0.27]] as const).flatMap(([x, z]): Part[] => [
    ['body', rail([0, -0.19, 0], [x, -0.19, z], 0.16, 0.18)],
    ['signal', rail([0, -0.07, 0], [x, -0.07, z], 0.053, 0.077)],
    ['trim', disc(0.148, 0.2, [x, -0.157, z], 16)],
    ['inset', disc(0.091, 0.039, [x, -0.049, z], 16)],
  ]),
  ['body', box([0.29, 0.19, 0.36], [0, -0.19, 0.45], 0.043)],
  ['trim', box([0.34, 0.19, 0.18], [0, -0.158, 0.62], 0.039)],
  ['signal', box([0.18, 0.062, 0.03], [0, -0.158, 0.716], 0.012)],
]).map(({ finish, geometry }) => ({ finish, geometry: geometry.rotateY(-Math.PI / 2) }))

const DEPLOYMENT = machine([
  ['inset', box([1.3, 0.13, 0.97], [0, -0.326, 0], 0.041)],
  ['body', box([1.12, 0.98, 0.69], [0, 0.18, -0.1], 0.064)],
  ...[-0.54, 0.54].map((x): Part => ['trim', box([0.095, 0.94, 0.22], [x, 0.17, 0.363], 0.024)]),
  ...[-0.15, 0.15, 0.45].flatMap((y, index): Part[] => [
    ['trim', box([1.02, 0.21, 0.76], [0, y, 0.03], 0.027)],
    ['inset', box([0.84, 0.139, 0.05], [0, y, 0.424], 0.018)],
    [index === 2 ? 'signal' : 'body', box([0.59, 0.046, 0.03], [-0.075, y, 0.454], 0.011)],
    ['trim', box([0.086, 0.047, 0.03], [0.293, y, 0.454], 0.01)],
  ]),
  ['body', box([1.28, 0.17, 0.98], [0, 0.668, 0], 0.058)],
  ['inset', box([0.85, 0.038, 0.63], [0, 0.757, 0], 0.017)],
  ...[-0.12, 0.15].flatMap((z): Part[] => [
    ['signal', rail([-0.23, 0.789, z + 0.09], [0, 0.789, z - 0.08], 0.038, 0.075)],
    ['signal', rail([0, 0.789, z - 0.08], [0.23, 0.789, z + 0.09], 0.038, 0.075)],
  ]),
])

const REPLICASET = machine([
  ['inset', box([1.52, 0.14, 0.83], [0, -0.28, 0], 0.056)],
  ['body', box([1.54, 0.12, 0.76], [0, -0.169, 0], 0.041)],
  ...[-0.48, 0, 0.48].flatMap((x): Part[] => [
    ['trim', box([0.39, 0.45, 0.59], [x, 0.085, -0.025], 0.068)],
    ['inset', box([0.29, 0.35, 0.052], [x, 0.085, 0.277], 0.036)],
    ['signal', box([0.12, 0.09, 0.042], [x, 0.085, 0.312], 0.025)],
    ['body', box([0.25, 0.045, 0.44], [x, 0.314, -0.025], 0.019)],
    ['signal', box([0.086, 0.024, 0.29], [x, 0.345, -0.025], 0.01)],
  ]),
])

const POD = machine([
  ['body', box([0.89, 0.14, 0.86], [0, -0.31, 0], 0.081)],
  ['inset', box([0.72, 0.09, 0.71], [0, -0.245, 0], 0.041)],
  ['signal', box([0.41, 0.43, 0.47], [0, 0.02, 0], 0.067)],
  ...[-0.133, 0.133].map((z): Part => ['body', box([0.47, 0.45, 0.075], [0, 0.02, z], 0.034)]),
  ...[-0.34, 0.34].flatMap((x): Part[] => [
    ['trim', box([0.065, 0.055, 0.72], [x, 0.386, 0], 0.024)],
    ...[-0.34, 0.34].map((z): Part => ['trim', box([0.07, 0.69, 0.07], [x, 0.054, z], 0.028)]),
  ]),
  ...[-0.34, 0.34].map((z): Part => ['trim', box([0.71, 0.055, 0.067], [0, 0.386, z], 0.024)]),
])

const POD_SHELL = box([0.83, 0.77, 0.83], [0, 0.053, 0], 0.113)

const HPA = machine([
  ['body', box([1.49, 0.15, 0.85], [0, -0.29, 0], 0.05)],
  ['inset', box([1.32, 0.05, 0.72], [0, -0.205, 0], 0.023)],
  ...[0.31, 0.57, 0.94].flatMap((height, index): Part[] => {
    const x = -0.49 + index * 0.34
    return [
      ['trim', box([0.23, height, 0.4], [x, -0.2 + height / 2, 0], 0.028)],
      ['inset', box([0.147, height * 0.72, 0.038], [x, -0.2 + height / 2, 0.206], 0.014)],
      ['signal', box([0.165, 0.054, 0.33], [x, -0.2 + height, 0], 0.013)],
    ]
  }),
  ['signal', rail([-0.67, 0.23, 0.29], [0.34, 0.23, 0.29], 0.042, 0.052)],
  ['trim', rail([0.59, -0.13, 0.07], [0.59, 0.63, 0.07], 0.072, 0.085)],
  ['trim', rail([0.47, 0.49, 0.07], [0.59, 0.66, 0.07], 0.07, 0.085)],
  ['trim', rail([0.71, 0.49, 0.07], [0.59, 0.66, 0.07], 0.07, 0.085)],
  ['trim', rail([0.47, 0.01, 0.07], [0.59, -0.16, 0.07], 0.07, 0.085)],
  ['trim', rail([0.71, 0.01, 0.07], [0.59, -0.16, 0.07], 0.07, 0.085)],
])

const CONFIGMAP = machine([
  ['inset', box([1.23, 0.13, 0.89], [0, -0.24, 0.12], 0.045, 0.16)],
  ['body', box([1.26, 0.12, 0.91], [0, -0.083, 0.045], 0.044, 0.06)],
  ['trim', box([1.28, 0.155, 0.94], [0, 0.087, -0.06], 0.05, -0.1)],
  ['inset', box([1.13, 0.024, 0.78], [0, 0.173, -0.062], 0.01, -0.1)],
  ...[-0.32, -0.075, 0.17].flatMap((z, index): Part[] => [
    ['signal', box([0.24, 0.051, 0.095], [-0.33, 0.198, z], 0.017, -0.1)],
    ['trim', box([index === 1 ? 0.34 : 0.49, 0.042, 0.069], [0.13, 0.195, z + 0.041], 0.014, -0.1)],
  ]),
])

const STATEFULSET = machine([
  ['body', box([1.44, 0.17, 0.87], [0, -0.28, 0], 0.06)],
  ...[-0.45, 0, 0.45].flatMap((x, index): Part[] => [
    ['body', box([0.33, 0.77, 0.67], [x, 0.15, 0], 0.047)],
    ['trim', box([0.34, 0.14, 0.69], [x, 0.47, 0], 0.04)],
    ['signal', box([0.07 + index * 0.056, 0.045, 0.026], [x, 0.29, 0.34], 0.01)],
  ]),
])

const SECRET = machine([
  ['body', box([0.97, 0.66, 0.74], [0, 0.02, 0], 0.069)],
  ['trim', box([0.71, 0.53, 0.075], [0, 0.02, 0.37], 0.041)],
  ['inset', disc(0.146, 0.035, [0, 0, 0], 18).rotateX(Math.PI / 2).translate(0, 0.055, 0.417)],
  ['signal', box([0.067, 0.12, 0.025], [0, 0.046, 0.433], 0.012)],
])

const PVC = machine([
  ['body', disc(0.57, 0.59, [0, -0.015, 0])],
  ...[-0.255, -0.03, 0.195].map((y): Part => ['trim', disc(0.59, 0.058, [0, y, 0])]),
  ['inset', disc(0.52, 0.055, [0, 0.287, 0])],
  ['signal', disc(0.31, 0.04, [0, 0.327, 0])],
  ['body', disc(0.245, 0.046, [0, 0.339, 0])],
])

const ENDPOINT_SLICE = machine([
  ['body', box([1.09, 0.15, 0.67], [0, -0.22, 0], 0.05)],
  ['inset', box([0.96, 0.045, 0.54], [0, -0.13, 0], 0.025)],
  ...[-0.31, 0, 0.31].flatMap((x): Part[] => [
    ['trim', box([0.21, 0.15, 0.34], [x, -0.045, 0], 0.026)],
    ['signal', box([0.09, 0.026, 0.15], [x, 0.041, 0], 0.012)],
  ]),
])

const MODELS: Record<ResourceKind, ReturnType<typeof machine>> = {
  git: GIT,
  argocd: ARGO,
  ingress: INGRESS,
  service: SERVICE,
  endpointslice: ENDPOINT_SLICE,
  deployment: DEPLOYMENT,
  statefulset: STATEFULSET,
  replicaset: REPLICASET,
  pod: POD,
  hpa: HPA,
  configmap: CONFIGMAP,
  secret: SECRET,
  pvc: PVC,
}

type Appearance = { accent: string; isTerminating: boolean; isSyncing: boolean }

function MachinedParts({ parts, accent, isTerminating, isSyncing }: Appearance & {
  parts: ReturnType<typeof machine>
}) {
  return parts.map(({ finish, geometry }) => {
    const signal = finish === 'signal'
    return (
      <mesh key={finish} geometry={geometry}>
        <meshStandardMaterial
          {...FINISHES[finish]}
          color={signal ? accent : FINISHES[finish].color}
          emissive={signal ? accent : '#000000'}
          emissiveIntensity={signal ? (isSyncing ? 0.58 : 0.28) : 0}
          transparent={isTerminating}
          opacity={isTerminating ? 0.55 : 1}
        />
      </mesh>
    )
  })
}

function SyncArrows(appearance: Appearance) {
  const rotor = useRef<Group>(null)
  useFrame((_, delta) => {
    if (rotor.current) rotor.current.rotation.y -= delta * (appearance.isSyncing ? 0.92 : 0.22)
  })
  return (
    <group ref={rotor}>
      <MachinedParts parts={ARGO_ARROWS} {...appearance} />
    </group>
  )
}

export function ResourceModel({ kind, apiKind, ...appearance }: Appearance & {
  kind: ResourceKind
  apiKind?: string
}) {
  const model = Object.hasOwn(MODELS, kind) ? MODELS[kind] : POD
  const parts = kind === 'ingress' && apiKind === 'HTTPRoute' ? HTTP_ROUTE : model
  return (
    <>
      <MachinedParts parts={parts} {...appearance} />
      {kind === 'argocd' && <SyncArrows {...appearance} />}
      {parts === POD && (
        <mesh geometry={POD_SHELL}>
          <meshPhysicalMaterial
            color={appearance.isTerminating ? '#a66d74' : '#9fb6c9'}
            roughness={0.22}
            clearcoat={0.6}
            transparent
            opacity={appearance.isTerminating ? 0.13 : 0.23}
            depthWrite={false}
          />
        </mesh>
      )}
    </>
  )
}
