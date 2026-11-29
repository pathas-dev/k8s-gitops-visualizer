import { useEffect, useRef, useState } from 'react'
import { ClusterTopology } from './components/ClusterTopology'
import { ControlPanel } from './components/ControlPanel'
import { InspectorPanel } from './components/InspectorPanel'
import { LearningView } from './components/LearningView'
import { ManifestGuideView } from './components/ManifestGuideView'
import { SimulationView } from './components/SimulationView'
import { TopCommandBar } from './components/TopCommandBar'
import { DOCKED_TOPOLOGY, WIDE_TOPOLOGY, isCompactTopology, useClusterStore, viewFromHash } from './store/useClusterStore'
import { useSimulationStore } from './store/useSimulationStore'

export function App() {
  const scenarioDockRef = useRef<HTMLElement>(null)
  const openDrawer = useRef<{ side: 'left' | 'right'; opener: HTMLElement | null; view: string } | null>(null)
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
      setActiveView(viewFromHash(window.location.hash))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [setActiveView])

  useEffect(() => {
    const docked = window.matchMedia(DOCKED_TOPOLOGY)
    const wide = window.matchMedia(WIDE_TOPOLOGY)
    const syncRails = () => {
      setLeftOpen(wide.matches)
      setRightOpen(docked.matches)
    }
    docked.addEventListener('change', syncRails)
    wide.addEventListener('change', syncRails)
    return () => {
      docked.removeEventListener('change', syncRails)
      wide.removeEventListener('change', syncRails)
    }
  }, [setLeftOpen, setRightOpen])

  useEffect(() => {
    const previous = openDrawer.current
    const side = isCompactTopology() && (activeView === 'simulation' || activeView === 'scenarios')
      ? rightOpen ? 'right' : leftOpen ? 'left' : null
      : null
    if (previous?.side === side && previous.view === activeView) return

    openDrawer.current = null
    if (side) {
      const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null
      openDrawer.current = { side, opener: focused, view: activeView }
      if (activeView !== 'simulation' || !useSimulationStore.getState().activeTour) {
        document.querySelector<HTMLElement>(`#${side}-topology-panel [data-close-drawer]`)?.focus()
      }
    } else if (previous?.view === activeView && isCompactTopology()) {
      const fallback = document.getElementById(`${previous.side}-topology-toggle`)
      const opener = previous.opener?.isConnected && !previous.opener.closest('[inert]') ? previous.opener : fallback
      if (opener !== document.body) opener?.focus()
      else fallback?.focus()
    }
  }, [activeView, leftOpen, rightOpen])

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
      if (e.key === 'Escape' && !e.defaultPrevented && openDrawer.current) {
        if (openDrawer.current.side === 'right') setRightOpen(false)
        else setLeftOpen(false)
        e.preventDefault()
        return
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.closest('button, a, select, pre, [role=button]'))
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
    setLeftOpen,
    setRightOpen,
  ])

  const canvasViewportClass = `fixed inset-x-0 bottom-0 top-[var(--app-header-height)] ${
    leftOpen ? 'xl:left-[18.5rem]' : ''
  } ${rightOpen ? 'xl:right-[22rem]' : ''}`

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[var(--bg-void)]">
      <TopCommandBar lightTheme={lightTheme} onToggleTheme={toggleTheme} />

      <LearningView active={activeView === 'learn'} />

      {activeView === 'simulation' && <SimulationView lightTheme={lightTheme} />}

      {activeView === 'scenarios' && (
        <>
          <div className={canvasViewportClass}>
            <ClusterTopology
              lightTheme={lightTheme}
              nodes={effectiveNodes}
              edges={effectiveEdges}
              selectedNodeId={selectedNodeId}
              onSelectNode={(id) => {
                selectNode(id)
                if (id && isCompactTopology()) setRightOpen(true)
              }}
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
