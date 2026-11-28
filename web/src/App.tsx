import { useEffect } from 'react'
import { ClusterScene } from './components/ClusterScene'
import { ControlPanel } from './components/ControlPanel'
import { InspectorPanel } from './components/InspectorPanel'
import { useClusterStore } from './store/useClusterStore'

export function App() {
  const {
    scenarios,
    scenarioId,
    stepIndex,
    selectedNodeId,
    isPlaying,
    playbackSpeed,
    layers,
    cameraPreset,
    cameraNonce,
    sandboxOverride,
    selectNode,
    nextStep,
    prevStep,
    togglePlaying,
    setCameraPreset,
    setLeftOpen,
    setRightOpen,
  } = useClusterStore()

  const activeScenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0]
  const currentStep = activeScenario.steps[stepIndex] ?? activeScenario.steps[0]

  const effectiveNodes = sandboxOverride?.nodes ?? currentStep.nodes
  const effectiveEdges = sandboxOverride?.edges ?? currentStep.edges

  useEffect(() => {
    if (window.innerWidth < 1024) {
      setLeftOpen(false)
      setRightOpen(false)
    }
  }, [setLeftOpen, setRightOpen])

  useEffect(() => {
    if (!isPlaying) return
    const intervalMs = Math.round(3200 / playbackSpeed)
    const timer = window.setInterval(() => {
      nextStep()
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [isPlaying, playbackSpeed, nextStep])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight') nextStep()
      else if (e.key === 'ArrowLeft') prevStep()
      else if (e.key === ' ') {
        e.preventDefault()
        togglePlaying()
      } else if (e.key === '1') setCameraPreset('iso')
      else if (e.key === '2') setCameraPreset('top')
      else if (e.key === '3') setCameraPreset('control')
      else if (e.key === '4') setCameraPreset('workloads')
      else if (e.key === 'Escape') selectNode(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [nextStep, prevStep, togglePlaying, setCameraPreset, selectNode])

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[var(--bg-void)]">
      <ClusterScene
        nodes={effectiveNodes}
        edges={effectiveEdges}
        selectedNodeId={selectedNodeId}
        layers={layers}
        cameraPreset={cameraPreset}
        cameraNonce={cameraNonce}
        onSelectNode={selectNode}
      />
      <ControlPanel />
      <InspectorPanel />
    </main>
  )
}

export default App
