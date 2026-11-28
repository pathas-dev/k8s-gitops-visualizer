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
    selectNode,
    nextStep,
    prevStep,
    togglePlaying,
  } = useClusterStore()

  const activeScenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0]
  const currentStep = activeScenario.steps[stepIndex] ?? activeScenario.steps[0]

  useEffect(() => {
    if (!isPlaying) return
    const timer = window.setInterval(() => {
      nextStep()
    }, 3200)
    return () => window.clearInterval(timer)
  }, [isPlaying, nextStep])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowRight') nextStep()
      else if (e.key === 'ArrowLeft') prevStep()
      else if (e.key === ' ') {
        e.preventDefault()
        togglePlaying()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [nextStep, prevStep, togglePlaying])

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#080c14]">
      <ClusterScene
        nodes={currentStep.nodes}
        edges={currentStep.edges}
        selectedNodeId={selectedNodeId}
        onSelectNode={selectNode}
      />
      <ControlPanel />
      <InspectorPanel />
    </main>
  )
}

export default App
