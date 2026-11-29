import { useEffect, useRef, useState } from 'react'
import { ClusterTopology } from './components/ClusterTopology'
import { ControlPanel } from './components/ControlPanel'
import { InspectorPanel } from './components/InspectorPanel'
import { ManifestGuideView } from './components/ManifestGuideView'
import { SimulationView } from './components/SimulationView'
import { TopCommandBar } from './components/TopCommandBar'
import { useClusterStore, type AppView } from './store/useClusterStore'
import { useSimulationStore } from './store/useSimulationStore'

function parseHashToView(hash: string): AppView {
  if (hash === '#guide') return 'guide'
  if (hash === '#scenarios' || hash === '#topology') return 'scenarios'
  return 'simulation'
}

export function App() {
  const scenarioDockRef = useRef<HTMLElement>(null)
  const [lightTheme, setLightTheme] = useState(document.documentElement.dataset.theme === 'light')
  const toggleTheme = () => {
    const theme = lightTheme ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    setLightTheme(theme === 'light')
    try {
      localStorage.setItem('k8s-visualizer-theme', theme)
    } catch {
      // Theme switching still works when storage is unavailable.
    }
  }

  const {
    activeView,
    scenarios,
    scenarioId,
    stepIndex,
    selectedNodeId,
    isPlaying,
    playbackSpeed,
    topologyView,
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

  const { wiringFromManifestId, cancelWiring, selectNode: selectSimNode } = useSimulationStore()

  const activeScenario = scenarios.find((s) => s.id === scenarioId) ?? scenarios[0]
  const currentStep = activeScenario.steps[stepIndex] ?? activeScenario.steps[0]

  const effectiveNodes = sandboxOverride?.nodes ?? currentStep.nodes
  const effectiveEdges = sandboxOverride?.edges ?? currentStep.edges

  useEffect(() => {
    const onHashChange = () => {
      setActiveView(parseHashToView(window.location.hash))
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
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.closest('button, a, select, [role=button]'))
      ) {
        return
      }

      if (activeView === 'simulation' || activeView === 'scenarios') {
        if (topologyView === '3d') {
          if (e.key === '1') setCameraPreset('iso')
          else if (e.key === '2') setCameraPreset('top')
          else if (e.key === '3') setCameraPreset('control')
          else if (e.key === '4') setCameraPreset('workloads')
        }
        if (e.key === 'Escape') {
          if (activeView === 'simulation') {
            if (wiringFromManifestId) cancelWiring()
            else selectSimNode(null)
          } else {
            selectNode(null)
          }
        }
      }

      if (activeView !== 'scenarios') return
      if (e.key === 'ArrowRight') nextStep()
      else if (e.key === 'ArrowLeft') prevStep()
      else if (e.key === ' ') {
        e.preventDefault()
        togglePlaying()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    activeView,
    topologyView,
    wiringFromManifestId,
    cancelWiring,
    selectSimNode,
    nextStep,
    prevStep,
    togglePlaying,
    setCameraPreset,
    selectNode,
  ])

  const canvasViewportClass = `fixed inset-x-0 bottom-0 top-13 ${
    leftOpen ? 'lg:left-[18.5rem]' : 'lg:left-0'
  } ${rightOpen ? 'lg:right-[22rem]' : 'lg:right-0'}`

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[var(--bg-void)]">
      <TopCommandBar lightTheme={lightTheme} onToggleTheme={toggleTheme} />

      {activeView === 'simulation' && <SimulationView lightTheme={lightTheme} />}

      {activeView === 'scenarios' && (
        <>
          <div className={canvasViewportClass}>
            <ClusterTopology
              lightTheme={lightTheme}
              nodes={effectiveNodes}
              edges={effectiveEdges}
              selectedNodeId={selectedNodeId}
              onSelectNode={selectNode}
              dockRef={scenarioDockRef}
            />
          </div>
          <ControlPanel dockRef={scenarioDockRef} />
          <InspectorPanel />
        </>
      )}

      {activeView === 'guide' && <ManifestGuideView />}
    </main>
  )
}

export default App
