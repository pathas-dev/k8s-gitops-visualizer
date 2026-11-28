import { useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import {
  ContactShadows,
  Grid,
  Html,
  OrbitControls,
  QuadraticBezierLine,
  RoundedBox,
} from '@react-three/drei'
import * as THREE from 'three'
import type { ClusterEdge, ClusterNode, ResourceHealth, ResourceKind } from '../types/topology'

const HEALTH_COLOR: Record<ResourceHealth, string> = {
  synced: '#10b981',
  syncing: '#06b6d4',
  'out-of-sync': '#f59e0b',
  degraded: '#f43f5e',
  terminating: '#fb7185',
}

const KIND_LABEL: Record<ResourceKind, string> = {
  git: 'GIT',
  argocd: 'ARGO CD',
  ingress: 'INGRESS',
  service: 'SERVICE',
  deployment: 'DEPLOY',
  replicaset: 'RS',
  pod: 'POD',
  hpa: 'HPA',
  configmap: 'CONFIG',
}

const EDGE_COLOR: Record<ClusterEdge['kind'], string> = {
  gitops: '#38bdf8',
  traffic: '#10b981',
  owns: '#818cf8',
}

interface NodeMeshProps {
  node: ClusterNode
  selected: boolean
  onSelect: (id: string) => void
}

function ResourceShape({
  kind,
  accent,
  isTerminating,
}: {
  kind: ResourceKind
  accent: string
  isTerminating: boolean
}) {
  const rotorRef = useRef<THREE.Mesh>(null)

  useFrame((_, delta) => {
    if (rotorRef.current) {
      rotorRef.current.rotation.y += delta * 0.65
    }
  })

  const bodyOpacity = isTerminating ? 0.45 : 0.96
  const baseMetalProps = {
    color: '#141c2c',
    metalness: 0.55,
    roughness: 0.28,
    transparent: isTerminating,
    opacity: bodyOpacity,
  } as const

  switch (kind) {
    case 'git':
      return (
        <group>
          <RoundedBox args={[1.25, 0.35, 1.25]} radius={0.08} smoothness={4} position={[0, -0.22, 0]}>
            <meshStandardMaterial {...baseMetalProps} />
          </RoundedBox>
          <mesh ref={rotorRef} position={[0, 0.32, 0]}>
            <octahedronGeometry args={[0.42, 0]} />
            <meshStandardMaterial
              color="#1e293b"
              emissive={accent}
              emissiveIntensity={0.45}
              metalness={0.4}
              roughness={0.2}
            />
          </mesh>
        </group>
      )

    case 'argocd':
      return (
        <group>
          <mesh position={[0, -0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.62, 0.075, 16, 40]} />
            <meshStandardMaterial
              color="#1e293b"
              emissive={accent}
              emissiveIntensity={0.65}
              metalness={0.6}
              roughness={0.2}
            />
          </mesh>
          <mesh ref={rotorRef} position={[0, 0.2, 0]}>
            <octahedronGeometry args={[0.36, 0]} />
            <meshStandardMaterial
              color="#0f172a"
              emissive={accent}
              emissiveIntensity={0.5}
              metalness={0.5}
              roughness={0.2}
            />
          </mesh>
        </group>
      )

    case 'ingress':
      return (
        <group>
          <RoundedBox args={[1.45, 0.22, 0.9]} radius={0.06} smoothness={4} position={[0, -0.25, 0]}>
            <meshStandardMaterial {...baseMetalProps} />
          </RoundedBox>
          <RoundedBox args={[0.2, 0.72, 0.72]} radius={0.05} smoothness={4} position={[-0.48, 0.14, 0]}>
            <meshStandardMaterial {...baseMetalProps} />
          </RoundedBox>
          <RoundedBox args={[0.2, 0.72, 0.72]} radius={0.05} smoothness={4} position={[0.48, 0.14, 0]}>
            <meshStandardMaterial {...baseMetalProps} />
          </RoundedBox>
          <RoundedBox args={[1.18, 0.16, 0.72]} radius={0.05} smoothness={4} position={[0, 0.52, 0]}>
            <meshStandardMaterial
              color="#162032"
              emissive={accent}
              emissiveIntensity={0.35}
              metalness={0.5}
              roughness={0.25}
            />
          </RoundedBox>
        </group>
      )

    case 'service':
      return (
        <group>
          <mesh position={[0, -0.12, 0]}>
            <cylinderGeometry args={[0.68, 0.76, 0.3, 6]} />
            <meshStandardMaterial {...baseMetalProps} />
          </mesh>
          <mesh position={[0, 0.16, 0]}>
            <cylinderGeometry args={[0.34, 0.34, 0.24, 6]} />
            <meshStandardMaterial
              color="#0f172a"
              emissive={accent}
              emissiveIntensity={0.55}
              metalness={0.5}
              roughness={0.2}
            />
          </mesh>
        </group>
      )

    case 'deployment':
      return (
        <group>
          <RoundedBox args={[1.35, 0.92, 1.1]} radius={0.1} smoothness={4} position={[0, 0.05, 0]}>
            <meshStandardMaterial {...baseMetalProps} />
          </RoundedBox>
          <RoundedBox args={[1.15, 0.12, 0.9]} radius={0.04} smoothness={4} position={[0, 0.56, 0]}>
            <meshStandardMaterial
              color="#0f172a"
              emissive={accent}
              emissiveIntensity={0.45}
              metalness={0.5}
              roughness={0.25}
            />
          </RoundedBox>
        </group>
      )

    case 'replicaset':
      return (
        <group>
          <RoundedBox args={[1.05, 0.72, 0.95]} radius={0.09} smoothness={4} position={[0, 0, 0]}>
            <meshStandardMaterial {...baseMetalProps} />
          </RoundedBox>
          <RoundedBox args={[1.08, 0.1, 0.98]} radius={0.03} smoothness={4} position={[0, 0.12, 0]}>
            <meshStandardMaterial
              color="#111827"
              emissive={accent}
              emissiveIntensity={0.45}
              metalness={0.5}
              roughness={0.2}
            />
          </RoundedBox>
        </group>
      )

    case 'pod':
    default:
      return (
        <group>
          <RoundedBox
            args={[0.78, 0.78, 0.78]}
            radius={0.14}
            smoothness={4}
            position={[0, 0.02, 0]}
          >
            <meshStandardMaterial
              color={isTerminating ? '#2b131d' : '#131d2e'}
              metalness={0.45}
              roughness={0.25}
              transparent={isTerminating}
              opacity={bodyOpacity}
            />
          </RoundedBox>
          <mesh position={[0, 0.02, 0]}>
            <sphereGeometry args={[0.2, 20, 20]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={isTerminating ? 0.35 : 0.9}
              roughness={0.15}
            />
          </mesh>
        </group>
      )
  }
}

function ResourceNodeMesh({ node, selected, onSelect }: NodeMeshProps) {
  const groupRef = useRef<THREE.Group>(null)
  const ringRef = useRef<THREE.Mesh>(null)
  const [hovered, setHovered] = useState(false)

  const accent = HEALTH_COLOR[node.health]
  const isTerminating = node.health === 'terminating'
  const isSyncing = node.health === 'syncing'

  useFrame((state, delta) => {
    if (!groupRef.current) return
    const targetY = node.position[1] + (selected ? 0.24 : hovered ? 0.12 : 0)
    const bob = isSyncing ? Math.sin(state.clock.elapsedTime * 3.2) * 0.06 : 0
    groupRef.current.position.y = THREE.MathUtils.lerp(
      groupRef.current.position.y,
      targetY + bob,
      Math.min(1, delta * 8),
    )
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = isSyncing
        ? 0.55 + Math.sin(state.clock.elapsedTime * 4.5) * 0.35
        : selected
          ? 0.95
          : 0.4
    }
  })

  return (
    <group
      ref={groupRef}
      position={node.position}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(node.id)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered(false)
        document.body.style.cursor = 'auto'
      }}
    >
      {/* Status base ring */}
      <mesh ref={ringRef} position={[0, -0.44, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.72, selected ? 0.86 : 0.81, 36]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={0.45}
          side={THREE.DoubleSide}
          transparent
          opacity={isTerminating ? 0.45 : 0.9}
        />
      </mesh>

      <ResourceShape kind={node.kind} accent={accent} isTerminating={isTerminating} />

      <Html position={[0, 1.02, 0]} center distanceFactor={13} zIndexRange={[10, 0]}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onSelect(node.id)
          }}
          className={`group flex items-center gap-1.5 rounded-lg border px-2 py-1 text-left backdrop-blur-md transition-all whitespace-nowrap cursor-pointer ${
            selected
              ? 'border-cyan-400/80 bg-slate-900/95 shadow-[0_0_16px_rgba(6,182,212,0.35)]'
              : 'border-slate-700/80 bg-slate-950/85 hover:border-slate-500'
          }`}
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: accent, boxShadow: `0 0 8px ${accent}` }}
          />
          <span className="text-[10px] font-semibold tracking-wider text-slate-400">
            {KIND_LABEL[node.kind]}
          </span>
          <span className="text-[11px] font-medium text-slate-100">{node.name}</span>
          {node.replicas && (
            <span className="rounded bg-slate-800/90 px-1 py-0.5 font-mono text-[10px] text-cyan-300">
              {node.replicas}
            </span>
          )}
        </button>
      </Html>
    </group>
  )
}

function EdgeConnection({
  edge,
  fromNode,
  toNode,
  index,
}: {
  edge: ClusterEdge
  fromNode: ClusterNode
  toNode: ClusterNode
  index: number
}) {
  const pulseRef = useRef<THREE.Mesh>(null)
  const start = useMemo<[number, number, number]>(
    () => [fromNode.position[0], fromNode.position[1] - 0.1, fromNode.position[2]],
    [fromNode.position],
  )
  const end = useMemo<[number, number, number]>(
    () => [toNode.position[0], toNode.position[1] - 0.1, toNode.position[2]],
    [toNode.position],
  )
  const mid = useMemo<[number, number, number]>(() => {
    const mx = (start[0] + end[0]) / 2
    const mz = (start[2] + end[2]) / 2
    const lift = edge.kind === 'gitops' ? 1.45 : edge.kind === 'traffic' ? 0.95 : 0.6
    return [mx, Math.max(start[1], end[1]) + lift, mz]
  }, [start, end, edge.kind])

  const color = EDGE_COLOR[edge.kind]

  useFrame((state) => {
    if (!pulseRef.current || !edge.active) return
    const speed = edge.kind === 'traffic' ? 0.65 : 0.45
    const t = (state.clock.elapsedTime * speed + index * 0.23) % 1
    const oneMinusT = 1 - t
    const x = oneMinusT * oneMinusT * start[0] + 2 * oneMinusT * t * mid[0] + t * t * end[0]
    const y = oneMinusT * oneMinusT * start[1] + 2 * oneMinusT * t * mid[1] + t * t * end[1]
    const z = oneMinusT * oneMinusT * start[2] + 2 * oneMinusT * t * mid[2] + t * t * end[2]
    pulseRef.current.position.set(x, y, z)
  })

  return (
    <group>
      <QuadraticBezierLine
        start={start}
        end={end}
        mid={mid}
        color={color}
        lineWidth={edge.active ? 1.8 : 1.1}
        transparent
        opacity={edge.active ? 0.72 : 0.24}
        dashed={!edge.active}
        dashScale={4}
      />
      {edge.active && (
        <mesh ref={pulseRef}>
          <sphereGeometry args={[0.075, 12, 12]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.6} />
        </mesh>
      )}
    </group>
  )
}

function ZonePlates() {
  const zones = [
    { label: 'GITOPS CONTROL PLANE', center: [-4.1, -0.45, -3.2] as const, size: [6.4, 2.7] as const, color: '#38bdf8' },
    { label: 'INGRESS & SERVICE', center: [-3.0, -0.45, 2.2] as const, size: [5.8, 2.5] as const, color: '#10b981' },
    { label: 'KUBERNETES WORKLOADS', center: [4.2, -0.45, -0.3] as const, size: [7.2, 8.8] as const, color: '#818cf8' },
  ]

  return (
    <group>
      {zones.map((z) => (
        <group key={z.label} position={[z.center[0], z.center[1], z.center[2]]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[z.size[0], z.size[1]]} />
            <meshBasicMaterial color={z.color} transparent opacity={0.035} />
          </mesh>
          <Html
            position={[-z.size[0] / 2 + 0.2, 0.02, -z.size[1] / 2 + 0.2]}
            transform
            rotation={[-Math.PI / 2, 0, 0]}
            zIndexRange={[1, 0]}
          >
            <div className="pointer-events-none select-none font-mono text-[10px] font-semibold tracking-[0.18em] text-slate-500/80 whitespace-nowrap">
              {z.label}
            </div>
          </Html>
        </group>
      ))}
    </group>
  )
}

interface ClusterSceneProps {
  nodes: ClusterNode[]
  edges: ClusterEdge[]
  selectedNodeId: string | null
  onSelectNode: (id: string | null) => void
}

export function ClusterScene({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
}: ClusterSceneProps) {
  const nodeMap = useMemo(() => {
    const map = new Map<string, ClusterNode>()
    for (const n of nodes) map.set(n.id, n)
    return map
  }, [nodes])

  return (
    <Canvas
      camera={{ position: [0.5, 9.8, 12.8], fov: 42, near: 0.1, far: 120 }}
      dpr={[1, 2]}
      onPointerMissed={() => onSelectNode(null)}
    >
      <color attach="background" args={['#080c14']} />
      <fog attach="fog" args={['#080c14', 18, 42]} />

      <ambientLight intensity={0.45} />
      <hemisphereLight args={['#bae6fd', '#0f172a', 0.65]} />
      <directionalLight position={[10, 16, 10]} intensity={1.3} color="#f8fafc" />
      <directionalLight position={[-12, 8, -10]} intensity={0.75} color="#38bdf8" />

      <Grid
        position={[0, -0.47, 0]}
        args={[40, 40]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#1e293b"
        sectionSize={4}
        sectionThickness={1}
        sectionColor="#334155"
        fadeDistance={28}
        fadeStrength={1.5}
      />

      <ContactShadows
        position={[0, -0.46, 0]}
        opacity={0.45}
        scale={26}
        blur={2.4}
        far={5}
        color="#020617"
      />

      <ZonePlates />

      {edges.map((edge, index) => {
        const fromNode = nodeMap.get(edge.from)
        const toNode = nodeMap.get(edge.to)
        if (!fromNode || !toNode) return null
        return (
          <EdgeConnection
            key={edge.id}
            edge={edge}
            fromNode={fromNode}
            toNode={toNode}
            index={index}
          />
        )
      })}

      {nodes.map((node) => (
        <ResourceNodeMesh
          key={node.id}
          node={node}
          selected={node.id === selectedNodeId}
          onSelect={(id) => onSelectNode(id)}
        />
      ))}

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.06}
        minDistance={6}
        maxDistance={26}
        maxPolarAngle={Math.PI / 2.15}
        target={[0.6, 0.2, -0.2]}
      />
    </Canvas>
  )
}
