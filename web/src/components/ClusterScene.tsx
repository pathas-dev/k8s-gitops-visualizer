import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type MutableRefObject,
} from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  ContactShadows,
  Environment,
  Grid,
  Lightformer,
  Line,
  OrbitControls,
  QuadraticBezierLine,
  RoundedBox,
} from '@react-three/drei'
import * as THREE from 'three'
import type { CameraPreset, SceneLayers } from '../store/useClusterStore'
import type { ClusterEdge, ClusterNode, ResourceHealth, ResourceKind } from '../types/topology'

const HEALTH_COLOR: Record<ResourceHealth, string> = {
  synced: '#6ca88e',
  syncing: '#7ca4cc',
  'out-of-sync': '#c89f5d',
  degraded: '#c97074',
  terminating: '#a66d74',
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
  gitops: '#7ca4cc',
  traffic: '#6ca88e',
  owns: '#b3a188',
}

const DEFAULT_LAYERS: SceneLayers = {
  gitops: true,
  traffic: true,
  owns: true,
  labels: true,
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { position: [number, number, number]; target: [number, number, number] }
> = {
  iso: { position: [0.65, 16.6, 23.2], target: [0.65, -0.55, 0.45] },
  top: { position: [0.65, 28.0, 0.85], target: [0.65, 0.0, 0.35] },
  control: { position: [-3.6, 8.2, 7.6], target: [-3.2, 0.1, -1.0] },
  workloads: { position: [5.4, 10.2, 12.6], target: [3.9, -0.2, 0.5] },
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
  isSyncing,
}: {
  kind: ResourceKind
  accent: string
  isTerminating: boolean
  isSyncing: boolean
}) {
  const rotorRef = useRef<THREE.Mesh>(null)
  const counterRingRef = useRef<THREE.Mesh>(null)

  useFrame((_, delta) => {
    const speed = isSyncing ? 1.35 : 0.55
    if (rotorRef.current) {
      rotorRef.current.rotation.y += delta * speed
    }
    if (counterRingRef.current) {
      counterRingRef.current.rotation.z -= delta * (speed * 0.7)
    }
  })

  const bodyOpacity = isTerminating ? 0.42 : 0.97
  const chassisProps = {
    color: '#232832',
    metalness: 0.42,
    roughness: 0.48,
    envMapIntensity: 1.0,
    transparent: isTerminating,
    opacity: bodyOpacity,
  } as const

  const trimProps = {
    color: '#313846',
    metalness: 0.5,
    roughness: 0.36,
    envMapIntensity: 1.05,
    transparent: isTerminating,
    opacity: bodyOpacity,
  } as const

  switch (kind) {
    case 'git':
      return (
        <group>
          <RoundedBox args={[1.28, 0.3, 1.28]} radius={0.07} smoothness={4} position={[0, -0.24, 0]}>
            <meshStandardMaterial {...chassisProps} />
          </RoundedBox>
          <RoundedBox args={[1.1, 0.06, 1.1]} radius={0.02} smoothness={2} position={[0, -0.07, 0]}>
            <meshStandardMaterial color="#272e3a" emissive={accent} emissiveIntensity={0.2} metalness={0.44} roughness={0.38} />
          </RoundedBox>
          <mesh ref={rotorRef} position={[0, 0.34, 0]}>
            <octahedronGeometry args={[0.4, 0]} />
            <meshStandardMaterial
              color="#252c38"
              emissive={accent}
              emissiveIntensity={0.26}
              metalness={0.46}
              roughness={0.32}
            />
          </mesh>
        </group>
      )

    case 'argocd':
      return (
        <group>
          <mesh position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.64, 0.065, 16, 48]} />
            <meshStandardMaterial
              color="#252c38"
              emissive={accent}
              emissiveIntensity={0.28}
              metalness={0.52}
              roughness={0.34}
            />
          </mesh>
          <mesh ref={counterRingRef} position={[0, 0.06, 0]} rotation={[-Math.PI / 2.25, 0.22, 0]}>
            <torusGeometry args={[0.47, 0.04, 14, 40]} />
            <meshStandardMaterial {...trimProps} emissive={accent} emissiveIntensity={0.18} />
          </mesh>
          <mesh ref={rotorRef} position={[0, 0.24, 0]}>
            <octahedronGeometry args={[0.32, 0]} />
            <meshStandardMaterial
              color="#1e242e"
              emissive={accent}
              emissiveIntensity={0.26}
              metalness={0.46}
              roughness={0.3}
            />
          </mesh>
        </group>
      )

    case 'ingress':
      return (
        <group>
          <RoundedBox args={[1.48, 0.18, 0.92]} radius={0.05} smoothness={4} position={[0, -0.28, 0]}>
            <meshStandardMaterial {...chassisProps} />
          </RoundedBox>
          <RoundedBox args={[0.2, 0.72, 0.68]} radius={0.05} smoothness={4} position={[-0.49, 0.12, 0]}>
            <meshStandardMaterial {...chassisProps} />
          </RoundedBox>
          <RoundedBox args={[0.2, 0.72, 0.68]} radius={0.05} smoothness={4} position={[0.49, 0.12, 0]}>
            <meshStandardMaterial {...chassisProps} />
          </RoundedBox>
          <RoundedBox args={[1.2, 0.15, 0.7]} radius={0.04} smoothness={4} position={[0, 0.51, 0]}>
            <meshStandardMaterial
              color="#262d39"
              emissive={accent}
              emissiveIntensity={0.22}
              metalness={0.48}
              roughness={0.34}
            />
          </RoundedBox>
          <RoundedBox args={[0.74, 0.05, 0.12]} radius={0.02} smoothness={2} position={[0, -0.17, 0.36]}>
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.38} />
          </RoundedBox>
        </group>
      )

    case 'service':
      return (
        <group>
          <mesh position={[0, -0.16, 0]}>
            <cylinderGeometry args={[0.68, 0.78, 0.28, 6]} />
            <meshStandardMaterial {...chassisProps} />
          </mesh>
          <mesh position={[0, 0.04, 0]}>
            <cylinderGeometry args={[0.5, 0.55, 0.12, 6]} />
            <meshStandardMaterial {...trimProps} />
          </mesh>
          <mesh position={[0, 0.21, 0]}>
            <cylinderGeometry args={[0.3, 0.3, 0.2, 6]} />
            <meshStandardMaterial
              color="#1e242e"
              emissive={accent}
              emissiveIntensity={0.28}
              metalness={0.46}
              roughness={0.3}
            />
          </mesh>
        </group>
      )

    case 'deployment':
      return (
        <group>
          <RoundedBox args={[1.38, 0.88, 1.12]} radius={0.09} smoothness={4} position={[0, 0.02, 0]}>
            <meshStandardMaterial {...chassisProps} />
          </RoundedBox>
          <RoundedBox args={[1.42, 0.08, 0.92]} radius={0.02} smoothness={2} position={[0, -0.18, 0]}>
            <meshStandardMaterial {...trimProps} />
          </RoundedBox>
          <RoundedBox args={[1.16, 0.11, 0.9]} radius={0.04} smoothness={4} position={[0, 0.52, 0]}>
            <meshStandardMaterial
              color="#1f2530"
              emissive={accent}
              emissiveIntensity={0.24}
              metalness={0.46}
              roughness={0.32}
            />
          </RoundedBox>
        </group>
      )

    case 'replicaset':
      return (
        <group>
          <RoundedBox args={[1.08, 0.68, 0.96]} radius={0.08} smoothness={4} position={[0, 0, 0]}>
            <meshStandardMaterial {...chassisProps} />
          </RoundedBox>
          <RoundedBox args={[1.12, 0.07, 1.0]} radius={0.02} smoothness={2} position={[0, 0.14, 0]}>
            <meshStandardMaterial
              color="#222834"
              emissive={accent}
              emissiveIntensity={0.22}
              metalness={0.46}
              roughness={0.32}
            />
          </RoundedBox>
          <RoundedBox args={[1.12, 0.06, 1.0]} radius={0.02} smoothness={2} position={[0, -0.12, 0]}>
            <meshStandardMaterial
              color="#222834"
              emissive={accent}
              emissiveIntensity={0.14}
              metalness={0.46}
              roughness={0.34}
            />
          </RoundedBox>
        </group>
      )

    case 'hpa':
      return (
        <group>
          <RoundedBox args={[1.22, 0.16, 0.88]} radius={0.05} smoothness={4} position={[0, -0.28, 0]}>
            <meshStandardMaterial {...chassisProps} />
          </RoundedBox>
          <RoundedBox args={[0.24, 0.42, 0.34]} radius={0.04} smoothness={3} position={[-0.36, -0.02, 0]}>
            <meshStandardMaterial color="#232a36" emissive={accent} emissiveIntensity={0.16} metalness={0.44} roughness={0.36} />
          </RoundedBox>
          <RoundedBox args={[0.24, 0.66, 0.34]} radius={0.04} smoothness={3} position={[0, 0.1, 0]}>
            <meshStandardMaterial color="#232a36" emissive={accent} emissiveIntensity={0.24} metalness={0.44} roughness={0.34} />
          </RoundedBox>
          <RoundedBox args={[0.24, 0.9, 0.34]} radius={0.04} smoothness={3} position={[0.36, 0.22, 0]}>
            <meshStandardMaterial color="#232a36" emissive={accent} emissiveIntensity={0.32} metalness={0.44} roughness={0.32} />
          </RoundedBox>
        </group>
      )

    case 'configmap':
      return (
        <group>
          {[-0.2, 0.04, 0.28].map((y, idx) => (
            <RoundedBox
              key={y}
              args={[1.14, 0.13, 0.86]}
              radius={0.04}
              smoothness={3}
              position={[0, y, 0]}
            >
              <meshStandardMaterial
                color="#232934"
                emissive={idx === 2 ? accent : '#000000'}
                emissiveIntensity={idx === 2 ? 0.2 : 0}
                metalness={0.45}
                roughness={0.38}
              />
            </RoundedBox>
          ))}
          <RoundedBox args={[0.88, 0.04, 0.08]} radius={0.015} smoothness={2} position={[0, 0.37, 0.34]}>
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.36} />
          </RoundedBox>
        </group>
      )

    case 'pod':
    default:
      return (
        <group>
          <RoundedBox
            args={[0.82, 0.82, 0.82]}
            radius={0.14}
            smoothness={4}
            position={[0, 0.02, 0]}
          >
            <meshPhysicalMaterial
              color={isTerminating ? '#332026' : '#2b3342'}
              metalness={0.12}
              roughness={0.22}
              clearcoat={0.55}
              clearcoatRoughness={0.2}
              transparent
              opacity={isTerminating ? 0.26 : 0.38}
            />
          </RoundedBox>
          <RoundedBox args={[0.36, 0.36, 0.36]} radius={0.07} smoothness={3} position={[0, 0.02, 0]}>
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={isTerminating ? 0.18 : 0.34}
              roughness={0.26}
              metalness={0.25}
            />
          </RoundedBox>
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
  const ringActive = selected || hovered || node.health !== 'synced'
  const ringColor = ringActive ? accent : '#3a4252'

  useFrame((state, delta) => {
    if (!groupRef.current) return
    const targetY = node.position[1] + (selected ? 0.24 : hovered ? 0.11 : 0)
    const bob = isSyncing ? Math.sin(state.clock.elapsedTime * 3.0) * 0.05 : 0
    groupRef.current.position.y = THREE.MathUtils.lerp(
      groupRef.current.position.y,
      targetY + bob,
      Math.min(1, delta * 8),
    )
    if (ringRef.current) {
      const mat = ringRef.current.material as THREE.MeshStandardMaterial
      mat.emissiveIntensity = isSyncing
        ? 0.28 + Math.sin(state.clock.elapsedTime * 4.0) * 0.14
        : selected
          ? 0.42
          : hovered
            ? 0.3
            : node.health !== 'synced'
              ? 0.24
              : 0.06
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
      <mesh ref={ringRef} position={[0, -0.44, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.72, selected ? 0.86 : 0.8, 40]} />
        <meshStandardMaterial
          color={ringColor}
          emissive={ringColor}
          emissiveIntensity={0.12}
          side={THREE.DoubleSide}
          transparent
          opacity={isTerminating ? 0.42 : ringActive ? 0.85 : 0.52}
        />
      </mesh>

      <ResourceShape
        kind={node.kind}
        accent={accent}
        isTerminating={isTerminating}
        isSyncing={isSyncing}
      />
    </group>
  )
}

function LabelProjector({
  nodes,
  selectedNodeId,
  enabled,
  labelRefs,
}: {
  nodes: ClusterNode[]
  selectedNodeId: string | null
  enabled: boolean
  labelRefs: MutableRefObject<Map<string, HTMLButtonElement>>
}) {
  const { camera, size } = useThree()
  const projectedVec = useMemo(() => new THREE.Vector3(), [])
  const worldVec = useMemo(() => new THREE.Vector3(), [])

  const projectAll = () => {
    if (!enabled) return
    camera.updateMatrixWorld()

    for (const node of nodes) {
      const btn = labelRefs.current.get(node.id)
      if (!btn) continue

      const yLift = node.id === selectedNodeId ? 0.24 : 0
      const labelOffset =
        node.kind === 'deployment' ? 1.24 : node.kind === 'replicaset' ? 0.88 : 1.08
      worldVec.set(node.position[0], node.position[1] + yLift + labelOffset, node.position[2])
      projectedVec.copy(worldVec).project(camera)

      if (projectedVec.z > 1 || projectedVec.z < -1) {
        btn.style.opacity = '0'
        btn.style.pointerEvents = 'none'
        continue
      }

      const px = (projectedVec.x * 0.5 + 0.5) * size.width
      const py = (-projectedVec.y * 0.5 + 0.5) * size.height
      const dist = camera.position.distanceTo(worldVec)
      const scale = THREE.MathUtils.clamp(20.2 / Math.max(dist, 1), 0.84, 0.96)

      btn.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`
      btn.style.opacity = '1'
      btn.style.pointerEvents = 'auto'
      btn.style.zIndex = node.id === selectedNodeId ? '20' : String(Math.max(1, Math.round((1 - projectedVec.z) * 10)))
    }
  }

  useEffect(() => {
    projectAll()
  })

  useFrame(() => {
    projectAll()
  })

  return null
}

function EdgeConnection({
  edge,
  fromNode,
  toNode,
  index,
  isFocused,
  hasSelection,
}: {
  edge: ClusterEdge
  fromNode: ClusterNode
  toNode: ClusterNode
  index: number
  isFocused: boolean
  hasSelection: boolean
}) {
  const pulseA = useRef<THREE.Mesh>(null)
  const pulseB = useRef<THREE.Mesh>(null)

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
    const lift = edge.kind === 'gitops' ? 1.45 : edge.kind === 'traffic' ? 0.92 : 0.56
    return [mx, Math.max(start[1], end[1]) + lift, mz]
  }, [start, end, edge.kind])

  const color = EDGE_COLOR[edge.kind]
  const showDualPulses = edge.active && edge.kind !== 'owns'

  const opacity = hasSelection
    ? isFocused
      ? edge.active
        ? 0.92
        : 0.48
      : edge.active
        ? 0.24
        : 0.1
    : edge.active
      ? 0.72
      : 0.25

  const lineWidth = isFocused ? (edge.active ? 2.2 : 1.4) : edge.active ? 1.7 : 1.05

  useFrame((state) => {
    if (!edge.active) return
    const speed = edge.kind === 'traffic' ? 0.62 : 0.42
    const setPos = (mesh: THREE.Mesh | null, phase: number) => {
      if (!mesh) return
      const t = (state.clock.elapsedTime * speed + index * 0.21 + phase) % 1
      const omt = 1 - t
      mesh.position.set(
        omt * omt * start[0] + 2 * omt * t * mid[0] + t * t * end[0],
        omt * omt * start[1] + 2 * omt * t * mid[1] + t * t * end[1],
        omt * omt * start[2] + 2 * omt * t * mid[2] + t * t * end[2],
      )
    }
    setPos(pulseA.current, 0)
    if (showDualPulses) {
      setPos(pulseB.current, 0.5)
    }
  })

  return (
    <group>
      <QuadraticBezierLine
        start={start}
        end={end}
        mid={mid}
        color={color}
        lineWidth={lineWidth}
        transparent
        opacity={opacity}
        dashed={!edge.active}
        dashScale={4}
      />
      {edge.active && (
        <mesh ref={pulseA}>
          <sphereGeometry args={[isFocused ? 0.08 : 0.062, 12, 12]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.55} />
        </mesh>
      )}
      {showDualPulses && (
        <mesh ref={pulseB}>
          <sphereGeometry args={[isFocused ? 0.07 : 0.052, 12, 12]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.45} />
        </mesh>
      )}
    </group>
  )
}

function ZoneFloorCaption({
  text,
  color,
  maxWidth = 4.2,
  position,
}: {
  text: string
  color: string
  maxWidth?: number
  position?: [number, number, number]
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 64
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.fillStyle = color
      ctx.globalAlpha = 0.74
      ctx.textBaseline = 'middle'
      ctx.fillText(text, 8, canvas.height / 2)
    }
    const tex = new THREE.CanvasTexture(canvas)
    tex.anisotropy = 4
    tex.needsUpdate = true
    return tex
  }, [text, color])

  useEffect(() => () => texture.dispose(), [texture])

  const planeW = Math.min(4.2, Math.max(2.0, maxWidth))
  const planeH = planeW * (64 / 640)

  return (
    <mesh position={position ?? [0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[planeW, planeH]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  )
}

type DynamicZoneId = 'gitops' | 'network' | 'workloads' | 'preview'

interface DynamicZonePlate {
  id: DynamicZoneId
  label: string
  color: string
  cx: number
  cz: number
  width: number
  depth: number
}

const UNIT_BORDER_POINTS: Array<[number, number, number]> = [
  [-0.5, 0.005, -0.5],
  [0.5, 0.005, -0.5],
  [0.5, 0.005, 0.5],
  [-0.5, 0.005, 0.5],
  [-0.5, 0.005, -0.5],
]

function buildDynamicZones(nodes: ClusterNode[]): DynamicZonePlate[] {
  if (nodes.length === 0) return []

  const previewNodes: ClusterNode[] = []
  const gitopsNodes: ClusterNode[] = []
  const networkNodes: ClusterNode[] = []
  const workloadNodes: ClusterNode[] = []

  for (const n of nodes) {
    if (n.namespace === 'demo-preview') {
      previewNodes.push(n)
    } else if (n.kind === 'git' || n.kind === 'argocd') {
      gitopsNodes.push(n)
    } else if (n.kind === 'ingress' || n.kind === 'service') {
      networkNodes.push(n)
    } else {
      workloadNodes.push(n)
    }
  }

  const measureBox = (
    id: DynamicZoneId,
    label: string,
    color: string,
    groupNodes: ClusterNode[],
  ): DynamicZonePlate => {
    let minX = Infinity
    let maxX = -Infinity
    let minZ = Infinity
    let maxZ = -Infinity
    for (const n of groupNodes) {
      if (n.position[0] < minX) minX = n.position[0]
      if (n.position[0] > maxX) maxX = n.position[0]
      if (n.position[2] < minZ) minZ = n.position[2]
      if (n.position[2] > maxZ) maxZ = n.position[2]
    }
    const padX = 1.1
    const padZTop = 1.3
    const padZBottom = 1.05
    const left = minX - padX
    const right = maxX + padX
    const top = minZ - padZTop
    const bottom = maxZ + padZBottom

    return {
      id,
      label,
      color,
      cx: (left + right) / 2,
      cz: (top + bottom) / 2,
      width: Math.max(2.6, right - left),
      depth: Math.max(2.35, bottom - top),
    }
  }

  const zones: DynamicZonePlate[] = []

  if (gitopsNodes.length > 0) {
    zones.push(measureBox('gitops', 'GITOPS CONTROL PLANE', '#7ca4cc', gitopsNodes))
  }

  if (networkNodes.length > 0) {
    const hasIng = networkNodes.some((n) => n.kind === 'ingress')
    const hasSvc = networkNodes.some((n) => n.kind === 'service')
    const netLabel =
      hasIng && hasSvc
        ? 'INGRESS & SERVICE'
        : hasIng
          ? 'INGRESS EDGE'
          : 'SERVICE ROUTING'
    zones.push(measureBox('network', netLabel, '#6ca88e', networkNodes))
  }

  if (workloadNodes.length > 0) {
    const kinds = new Set(workloadNodes.map((n) => n.kind))
    const hasCfg = kinds.has('configmap')
    const hasHpa = kinds.has('hpa')
    const hasDeploy = kinds.has('deployment') || kinds.has('replicaset')
    const hasPod = kinds.has('pod')

    let workLabel = 'KUBERNETES WORKLOADS'
    if (kinds.size === 1 && hasCfg) workLabel = 'CONFIGMAP'
    else if (kinds.size === 1 && hasHpa) workLabel = 'AUTOSCALING (HPA)'
    else if (!hasDeploy && !hasPod && hasCfg && hasHpa) workLabel = 'CONFIG & HPA'
    else if (!hasDeploy && !hasCfg && !hasHpa && hasPod) workLabel = 'STANDALONE PODS'
    else if (hasCfg) workLabel = 'WORKLOADS & CONFIG'

    zones.push(measureBox('workloads', workLabel, '#b3a188', workloadNodes))
  }

  if (previewNodes.length > 0) {
    zones.push(measureBox('preview', 'PREVIEW NAMESPACE', '#c89f5d', previewNodes))
  }

  return zones
}

function ZonePlateItem({ zone }: { zone: DynamicZonePlate }) {
  const outerRef = useRef<THREE.Group>(null)
  const fillRef = useRef<THREE.Mesh>(null)
  const borderRef = useRef<THREE.Group>(null)
  const captionGroupRef = useRef<THREE.Group>(null)

  const curRef = useRef({
    cx: zone.cx,
    cz: zone.cz,
    width: zone.width,
    depth: zone.depth,
  })

  const captionMaxW = Math.min(4.2, Math.max(2.0, zone.width - 0.28))

  useFrame((_, delta) => {
    const alpha = Math.min(1, delta * 9)
    const cur = curRef.current
    cur.cx = THREE.MathUtils.lerp(cur.cx, zone.cx, alpha)
    cur.cz = THREE.MathUtils.lerp(cur.cz, zone.cz, alpha)
    cur.width = THREE.MathUtils.lerp(cur.width, zone.width, alpha)
    cur.depth = THREE.MathUtils.lerp(cur.depth, zone.depth, alpha)

    if (outerRef.current) {
      outerRef.current.position.set(cur.cx, -0.45, cur.cz)
    }
    if (fillRef.current) {
      fillRef.current.scale.set(cur.width, cur.depth, 1)
    }
    if (borderRef.current) {
      borderRef.current.scale.set(cur.width, 1, cur.depth)
    }
    if (captionGroupRef.current) {
      const capW = Math.min(4.2, Math.max(2.0, cur.width - 0.28))
      captionGroupRef.current.position.set(
        -cur.width / 2 + capW / 2 + 0.16,
        0.015,
        -cur.depth / 2 + 0.3,
      )
    }
  })

  return (
    <group ref={outerRef} position={[zone.cx, -0.45, zone.cz]}>
      <mesh
        ref={fillRef}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[zone.width, zone.depth, 1]}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color={zone.color} transparent opacity={0.025} />
      </mesh>
      <group ref={borderRef} scale={[zone.width, 1, zone.depth]}>
        <Line
          points={UNIT_BORDER_POINTS}
          color={zone.color}
          lineWidth={1}
          transparent
          opacity={0.24}
        />
      </group>
      <group
        ref={captionGroupRef}
        position={[
          -zone.width / 2 + captionMaxW / 2 + 0.16,
          0.015,
          -zone.depth / 2 + 0.3,
        ]}
      >
        <ZoneFloorCaption text={zone.label} color={zone.color} maxWidth={captionMaxW} />
      </group>
    </group>
  )
}

function ZonePlates({ nodes }: { nodes: ClusterNode[] }) {
  const zones = useMemo(() => buildDynamicZones(nodes), [nodes])

  if (zones.length === 0) {
    return (
      <group position={[0.5, -0.45, 0.2]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[7.4, 4.4]} />
          <meshBasicMaterial color="#475569" transparent opacity={0.02} />
        </mesh>
        <Line
          points={[
            [-3.7, 0.005, -2.2],
            [3.7, 0.005, -2.2],
            [3.7, 0.005, 2.2],
            [-3.7, 0.005, 2.2],
            [-3.7, 0.005, -2.2],
          ]}
          color="#475569"
          lineWidth={1}
          transparent
          opacity={0.32}
          dashed
          dashScale={3}
        />
        <ZoneFloorCaption
          text="EMPTY CLUSTER · ADD RESOURCES"
          color="#64748b"
          maxWidth={4.2}
          position={[-3.7 + 2.1 + 0.18, 0.015, -2.2 + 0.32]}
        />
      </group>
    )
  }

  return (
    <group>
      {zones.map((z) => (
        <ZonePlateItem key={z.id} zone={z} />
      ))}
    </group>
  )
}

function StudioLighting() {
  return (
    <>
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={1.7}
          color="#edf1f7"
          scale={[18, 12, 1]}
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.05}
          color="#9db3cc"
          scale={[10, 6, 1]}
          position={[-14, 5, -6]}
          rotation={[0, Math.PI / 2.2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.85}
          color="#dfd3c2"
          scale={[10, 6, 1]}
          position={[14, 4, 6]}
          rotation={[0, -Math.PI / 2.2, 0]}
        />
      </Environment>

      <ambientLight intensity={0.44} />
      <hemisphereLight args={['#b8c5d6', '#111317', 0.55]} />
      <directionalLight position={[10, 16, 10]} intensity={1.1} color="#f5f7fa" />
      <directionalLight position={[-12, 8, -10]} intensity={0.42} color="#8ba6c4" />
    </>
  )
}

function CameraRig({
  preset,
  nonce,
}: {
  preset: CameraPreset
  nonce: number
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const { camera } = useThree()
  const animatingRef = useRef(false)
  const goalPos = useRef(new THREE.Vector3(...CAMERA_PRESETS.iso.position))
  const goalTarget = useRef(new THREE.Vector3(...CAMERA_PRESETS.iso.target))

  useEffect(() => {
    if (nonce === 0) return
    const cfg = CAMERA_PRESETS[preset]
    goalPos.current.set(...cfg.position)
    goalTarget.current.set(...cfg.target)
    animatingRef.current = true
  }, [preset, nonce])

  useFrame((_, delta) => {
    if (!animatingRef.current || !controlsRef.current) return
    const alpha = Math.min(1, delta * 5.2)
    camera.position.lerp(goalPos.current, alpha)
    controlsRef.current.target.lerp(goalTarget.current, alpha)
    controlsRef.current.update()

    if (
      camera.position.distanceTo(goalPos.current) < 0.04 &&
      controlsRef.current.target.distanceTo(goalTarget.current) < 0.04
    ) {
      animatingRef.current = false
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.06}
      minDistance={5.5}
      maxDistance={42}
      minPolarAngle={0.02}
      maxPolarAngle={Math.PI / 2.12}
      target={CAMERA_PRESETS.iso.target}
      onStart={() => {
        animatingRef.current = false
      }}
    />
  )
}

interface ClusterSceneProps {
  lightTheme: boolean
  nodes: ClusterNode[]
  edges: ClusterEdge[]
  selectedNodeId: string | null
  layers?: SceneLayers
  cameraPreset?: CameraPreset
  cameraNonce?: number
  onSelectNode: (id: string | null) => void
}

export function ClusterScene({
  lightTheme,
  nodes,
  edges,
  selectedNodeId,
  layers = DEFAULT_LAYERS,
  cameraPreset = 'iso',
  cameraNonce = 0,
  onSelectNode,
}: ClusterSceneProps) {
  const background = lightTheme ? '#e9eef4' : '#111317'
  const labelRefs = useRef<Map<string, HTMLButtonElement>>(new Map())

  const nodeMap = useMemo(() => {
    const map = new Map<string, ClusterNode>()
    for (const n of nodes) map.set(n.id, n)
    return map
  }, [nodes])

  const visibleEdges = useMemo(
    () => edges.filter((e) => layers[e.kind]),
    [edges, layers],
  )

  return (
    <div className="relative h-full w-full overflow-hidden">
      <Canvas
        camera={{ position: CAMERA_PRESETS.iso.position, fov: 42, near: 0.1, far: 140 }}
        dpr={[1, 2]}
        onPointerMissed={() => onSelectNode(null)}
      >
        <color attach="background" args={[background]} />
        <fog attach="fog" args={[background, 28, 62]} />

        <StudioLighting />

        <Grid
          position={[0, -0.47, 0]}
          args={[64, 64]}
          cellSize={1}
          cellThickness={0.45}
          cellColor={lightTheme ? '#c5d1df' : '#1d2129'}
          sectionSize={4}
          sectionThickness={0.95}
          sectionColor={lightTheme ? '#a7b8cb' : '#2b313d'}
          fadeDistance={44}
          fadeStrength={1.6}
        />

        <ContactShadows
          position={[0, -0.46, 0]}
          opacity={lightTheme ? 0.24 : 0.5}
          scale={42}
          blur={2.4}
          far={5}
          color="#030508"
        />

        <ZonePlates nodes={nodes} />

        {visibleEdges.map((edge, index) => {
          const fromNode = nodeMap.get(edge.from)
          const toNode = nodeMap.get(edge.to)
          if (!fromNode || !toNode) return null
          const isFocused =
            selectedNodeId !== null && (edge.from === selectedNodeId || edge.to === selectedNodeId)
          return (
            <EdgeConnection
              key={edge.id}
              edge={edge}
              fromNode={fromNode}
              toNode={toNode}
              index={index}
              isFocused={isFocused}
              hasSelection={selectedNodeId !== null}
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

        <LabelProjector
          nodes={nodes}
          selectedNodeId={selectedNodeId}
          enabled={layers.labels}
          labelRefs={labelRefs}
        />

        <CameraRig preset={cameraPreset} nonce={cameraNonce} />
      </Canvas>

      {/* Projected 3D Resource Labels Overlay (no nested ReactDOM.createRoot) */}
      {layers.labels && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {nodes.map((node) => {
            const accent = HEALTH_COLOR[node.health]
            const selected = node.id === selectedNodeId
            const badgeText = node.replicas ?? node.metrics
            return (
              <button
                key={node.id}
                ref={(el) => {
                  if (el) labelRefs.current.set(node.id, el)
                  else labelRefs.current.delete(node.id)
                }}
                type="button"
                title={node.name}
                onClick={() => onSelectNode(node.id)}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  opacity: 0,
                  transformOrigin: 'center center',
                  boxShadow: 'var(--label-shadow)',
                }}
                className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-left backdrop-blur-md transition-colors whitespace-nowrap cursor-pointer ${
                  selected
                    ? 'border-[#7ca4cc]/80 bg-[var(--bg-label-active)]/98'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-label)]/94 hover:border-[var(--border-strong)] hover:bg-[var(--bg-label-active)]/96'
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: accent }}
                />
                <span className="font-mono-tech text-[10.5px] font-semibold tracking-[0.06em] text-[var(--ink-muted)]">
                  {node.apiKind === 'HTTPRoute' ? 'HTTPRoute' : KIND_LABEL[node.kind]}
                </span>
                <span className="max-w-[122px] truncate text-[12px] font-semibold text-[var(--ink-primary)]">
                  {node.name}
                </span>
                {badgeText && (
                  <span
                    className="font-mono-tech rounded bg-[var(--bg-selection)] px-1.5 py-0.5 text-[10.5px] font-medium"
                    style={{ color: `color-mix(in oklch, ${accent} var(--ink-mix), var(--ink-primary))` }}
                  >
                    {badgeText}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
