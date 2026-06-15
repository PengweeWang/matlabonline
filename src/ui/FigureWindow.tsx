import { useSyncExternalStore, useRef, useEffect, useState } from 'react'
import type { IDockviewPanelProps } from 'dockview-core'
import type { PlotManager } from '../engine/PlotManager'
import { matlabPlotlyTheme } from '../engine/plotlyTheme'

interface FigureWindowParams {
  plotManager: PlotManager
  figureId: number
}

export default function FigureWindow(props: IDockviewPanelProps<FigureWindowParams>) {
  const { plotManager, figureId } = props.params
  const containerRef = useRef<HTMLDivElement>(null)
  const plotlyRef = useRef<any>(null)
  const [plotlyReady, setPlotlyReady] = useState(false)

  // Subscribe to PlotManager state changes — version triggers re-render
  const version = useSyncExternalStore(
    plotManager.subscribe.bind(plotManager),
    plotManager.getSnapshot.bind(plotManager),
  )

  const figure = plotManager.getFigure(figureId)

  // Load Plotly once on mount
  useEffect(() => {
    let cancelled = false
    import('plotly.js-dist-min').then((mod) => {
      if (cancelled) return
      // Handle both ESM default export and CJS/UMD
      plotlyRef.current = mod.default || mod
      setPlotlyReady(true)
    })
    return () => {
      cancelled = true
      if (plotlyRef.current && containerRef.current) {
        plotlyRef.current.purge(containerRef.current)
      }
    }
  }, [])

  // Update chart when version changes or Plotly loads
  useEffect(() => {
    if (!figure || !containerRef.current || !plotlyRef.current) return

    const data = figure.traces.map((trace) => {
      const t: Record<string, any> = { ...trace }
      if (trace.line) t.line = { ...trace.line }
      if (trace.marker) t.marker = { ...trace.marker }
      return t
    })
    const layout: Record<string, any> = {
      ...figure.layout,
      template: matlabPlotlyTheme,
      autosize: true,
      margin: { l: 50, r: 20, t: 40, b: 40 },
      paper_bgcolor: '#1e1e1e',
      plot_bgcolor: '#1e1e1e',
      font: { color: '#cccccc', family: 'Consolas, monospace', size: 12 },
    }
    if (figure.subplots.size > 0) {
      const firstSubplot = figure.subplots.values().next().value
      if (firstSubplot) {
        layout.grid = { rows: firstSubplot.rows, columns: firstSubplot.cols, pattern: 'independent' }
      }
    }
    plotlyRef.current.react(containerRef.current, data, layout, { responsive: true, displaylogo: false })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, figureId, plotlyReady])

  if (!figure) return <div className="figure-empty">No figure data</div>

  return (
    <div className="figure-window" ref={containerRef} />
  )
}
