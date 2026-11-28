import { useEffect } from 'react'
import { ClusterScene } from './components/ClusterScene'
import { ControlPanel } from './components/ControlPanel'
import { InspectorPanel } from './components/InspectorPanel'
import { ManifestGuideView } from './components/ManifestGuideView'
import { TopCommandBar } from './components/TopCommandBar'
import { useClusterStore } from './store/useClusterStore'

export function App() {
  const {
    activeView,
    scenarios,
    scenarioId,
    stepIndex,
    selectedNodeId,
    isPlaying,
    playbackSpeed,
    layers,
    cameraPreset,
    cameraNonce,
    leftOpen,
    rightOpen,
    sandboxOverride,
    setActiveView,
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
    const onHashChange = () => {
      const next = window.location.hash === '#guide' ? 'guide' : 'scenarios'
      setActiveView(next)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [setActiveView])

  useEffect(() => {
    const mql = window.matchMedia('(min-width: 1024px)')
    const syncRails = (matches: boolean) => {
      setLeftOpen(matches)
      setRightOpen(matches)
    }

    syncRails(mql.matches)
    const onChange = (e: MediaQueryListEvent) => syncRails(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [setLeftOpen, setRightOpen])

  useEffect(() => {
    if (!isPlaying || activeView !== 'scenarios') return
    const intervalMs = Math.round(3200 / playbackSpeed)
    const timer = window.setInterval(() => {
      nextStep()
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [isPlaying, playbackSpeed, activeView, nextStep])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'g' || e.key === 'G') {
        setActiveView(activeView === 'scenarios' ? 'guide' : 'scenarios')
        return
      }
      if (activeView !== 'scenarios') return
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
  }, [activeView, setActiveView, nextStep, prevStep, togglePlaying, setCameraPreset, selectNode])

  const canvasViewportClass = `fixed inset-x-0 bottom-0 top-13 ${
    leftOpen ? 'lg:left-[18.5rem]' : 'lg:left-0'
  } ${rightOpen ? 'lg:right-[22rem]' : 'lg:right-0'}`

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[var(--bg-void)]">
      <TopCommandBar />

      {activeView === 'scenarios' ? (
        <>
          <div className={canvasViewportClass}>
            <ClusterScene
              nodes={effectiveNodes}
              edges={effectiveEdges}
              selectedNodeId={selectedNodeId}
              layers={layers}
              cameraPreset={cameraPreset}
              cameraNonce={cameraNonce}
              onSelectNode={selectNode}
            />
          </div>
          <ControlPanel />
          <InspectorPanel />
        </>
      ) : (
        <ManifestGuideView />
      )}
    </main>
  )
}

export default App
