// PlotManager - manages MATLAB-style figure state for Plotly.js rendering

import type { MatlabValue } from './mathEngine'
import { isMatrix, isNumber, toScalar } from './mathEngine'
import { parseLineSpec } from './lineSpec'

export interface FigureState {
  id: number
  traces: Record<string, any>[]
  layout: Record<string, any>
  hold: boolean
  subplots: Map<number, SubplotState>
  currentSubplot: number | null
}

export interface SubplotState {
  rows: number
  cols: number
  index: number
  traces: Record<string, any>[]
  layout: Record<string, any>
}

export class PlotManager {
  private figures: Map<number, FigureState> = new Map()
  private currentFigureId: number = 0
  private figureCounter: number = 0
  private _version: number = 0
  private listeners: Set<() => void> = new Set()
  private onFigureCreated: (figureId: number) => void

  constructor(onFigureCreated: (figureId: number) => void) {
    this.onFigureCreated = onFigureCreated
  }

  // useSyncExternalStore interface
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  getSnapshot(): number {
    return this._version
  }

  private notify(): void {
    this._version++
    this.listeners.forEach(l => l())
  }

  // === Figure management ===

  figure(n?: number): number {
    if (n !== undefined) {
      if (!this.figures.has(n)) {
        this.figures.set(n, this.createFigure(n))
        this.onFigureCreated(n)
      }
      this.currentFigureId = n
      return n
    }
    // No arg: create new figure
    this.figureCounter++
    const id = this.figureCounter
    this.figures.set(id, this.createFigure(id))
    this.onFigureCreated(id)
    return id
  }

  clf(): void {
    const fig = this.getCurrentFigure()
    fig.traces = []
    fig.layout = {}
    fig.subplots.clear()
    fig.currentSubplot = null
    this.notify()
  }

  removeFigure(id: number): void {
    this.figures.delete(id)
    // If the removed figure was the current one, reset currentFigureId
    if (this.currentFigureId === id) {
      this.currentFigureId = 0
    }
  }

  // === Plotting commands ===

  plot(args: MatlabValue[]): void {
    const fig = this.getCurrentFigure()
    const traces = this.parseXYArgs(args, 'scatter')
    if (fig.hold) {
      fig.traces.push(...traces)
    } else {
      fig.traces = traces
    }
    this.notify()
  }

  scatter(args: MatlabValue[]): void {
    const fig = this.getCurrentFigure()
    const traces = this.parseXYArgs(args, 'scatter')
    for (const t of traces) {
      t.mode = 'markers'
    }
    if (fig.hold) {
      fig.traces.push(...traces)
    } else {
      fig.traces = traces
    }
    this.notify()
  }

  bar(args: MatlabValue[]): void {
    const fig = this.getCurrentFigure()
    const traces = this.parseXYArgs(args, 'bar')
    if (fig.hold) {
      fig.traces.push(...traces)
    } else {
      fig.traces = traces
    }
    this.notify()
  }

  histogram(x: MatlabValue, nbins?: MatlabValue): void {
    const fig = this.getCurrentFigure()
    const trace: Record<string, any> = {
      type: 'histogram',
      ...this.extractVector('y', x),
    }
    if (nbins !== undefined && nbins !== null) {
      trace.nbinsx = toScalar(nbins)
    }
    if (fig.hold) {
      fig.traces.push(trace)
    } else {
      fig.traces = [trace]
    }
    this.notify()
  }

  stem(args: MatlabValue[]): void {
    const fig = this.getCurrentFigure()
    const traces = this.parseXYArgs(args, 'scatter')
    for (const t of traces) {
      t.mode = 'markers'
      t.marker = { ...t.marker, symbol: 'line-ew-open' }
    }
    if (fig.hold) {
      fig.traces.push(...traces)
    } else {
      fig.traces = traces
    }
    this.notify()
  }

  area(args: MatlabValue[]): void {
    const fig = this.getCurrentFigure()
    const traces = this.parseXYArgs(args, 'scatter')
    for (const t of traces) {
      t.fill = 'tozeroy'
    }
    if (fig.hold) {
      fig.traces.push(...traces)
    } else {
      fig.traces = traces
    }
    this.notify()
  }

  surf(args: MatlabValue[]): void {
    const fig = this.getCurrentFigure()
    const trace = this.parseSurfArgs(args, 'surface')
    if (fig.hold) {
      fig.traces.push(trace)
    } else {
      fig.traces = [trace]
    }
    this.notify()
  }

  contour(args: MatlabValue[]): void {
    const fig = this.getCurrentFigure()
    const trace = this.parseSurfArgs(args, 'contour')
    if (fig.hold) {
      fig.traces.push(trace)
    } else {
      fig.traces = [trace]
    }
    this.notify()
  }

  mesh(args: MatlabValue[]): void {
    const fig = this.getCurrentFigure()
    const trace = this.parseSurfArgs(args, 'mesh3d')
    if (fig.hold) {
      fig.traces.push(trace)
    } else {
      fig.traces = [trace]
    }
    this.notify()
  }

  // === Axis settings ===

  xlabel(label: string): void {
    const fig = this.getCurrentFigure()
    if (!fig.layout.xaxis) fig.layout.xaxis = {}
    fig.layout.xaxis.title = { text: String(label) }
    this.notify()
  }

  ylabel(label: string): void {
    const fig = this.getCurrentFigure()
    if (!fig.layout.yaxis) fig.layout.yaxis = {}
    fig.layout.yaxis.title = { text: String(label) }
    this.notify()
  }

  title(label: string): void {
    const fig = this.getCurrentFigure()
    fig.layout.title = { text: String(label) }
    this.notify()
  }

  legend(...labels: string[]): void {
    const fig = this.getCurrentFigure()
    // Assign names to traces
    for (let i = 0; i < labels.length && i < fig.traces.length; i++) {
      fig.traces[i].name = labels[i]
    }
    fig.layout.showlegend = true
    this.notify()
  }

  xlim(min: number, max: number): void {
    const fig = this.getCurrentFigure()
    if (!fig.layout.xaxis) fig.layout.xaxis = {}
    fig.layout.xaxis.range = [min, max]
    this.notify()
  }

  ylim(min: number, max: number): void {
    const fig = this.getCurrentFigure()
    if (!fig.layout.yaxis) fig.layout.yaxis = {}
    fig.layout.yaxis.range = [min, max]
    this.notify()
  }

  grid(on: boolean): void {
    const fig = this.getCurrentFigure()
    if (!fig.layout.xaxis) fig.layout.xaxis = {}
    if (!fig.layout.yaxis) fig.layout.yaxis = {}
    fig.layout.xaxis.showgrid = on
    fig.layout.yaxis.showgrid = on
    this.notify()
  }

  hold(on: boolean): void {
    const fig = this.getCurrentFigure()
    fig.hold = on
  }

  subplot(m: number, n: number, p: number): void {
    const fig = this.getCurrentFigure()
    fig.currentSubplot = p
    if (!fig.subplots.has(p)) {
      fig.subplots.set(p, {
        rows: m,
        cols: n,
        index: p,
        traces: [],
        layout: {},
      })
    }
    // Set subplot layout
    fig.layout.grid = { rows: m, columns: n, pattern: 'independent' }
    this.notify()
  }

  // === Query ===

  getFigure(id: number): FigureState | undefined {
    return this.figures.get(id)
  }

  getCurrentFigure(): FigureState {
    if (!this.figures.has(this.currentFigureId)) {
      // Auto-create figure 1 if none exists (MATLAB behavior)
      this.figure(this.currentFigureId > 0 ? this.currentFigureId : 1)
    }
    return this.figures.get(this.currentFigureId)!
  }

  getAllFigures(): Map<number, FigureState> {
    return this.figures
  }

  // === Internal helpers ===

  private createFigure(id: number): FigureState {
    return {
      id,
      traces: [],
      layout: {},
      hold: false,
      subplots: new Map(),
      currentSubplot: null,
    }
  }

  private extractVector(axis: 'x' | 'y' | 'z', value: MatlabValue): Record<string, any> {
    if (isMatrix(value)) {
      const m = (value as any).data
      const size = m.size() as number[]
      if (size.length === 1 || (size.length === 2 && (size[0] === 1 || size[1] === 1))) {
        const arr = m.toArray()
        const flat = size[0] === 1 ? arr[0] : arr.map((r: number[]) => r[0])
        return { [axis]: flat }
      }
      return { [axis]: m.toArray() }
    }
    if (isNumber(value)) {
      return { [axis]: [value] }
    }
    return { [axis]: [0] }
  }

  private parseXYArgs(args: MatlabValue[], traceType: string): Record<string, any>[] {
    const traces: Record<string, any>[] = []

    // Find lineSpec in args
    let lineSpecStr: string | null = null
    const nonSpecArgs: MatlabValue[] = []
    for (const arg of args) {
      if (typeof arg === 'string' && /^[rgbcmykw\-\.o\+\*xsd\^v><ph]+$/.test(arg)) {
        lineSpecStr = arg
      } else {
        nonSpecArgs.push(arg)
      }
    }

    const lineSpec = lineSpecStr ? parseLineSpec(lineSpecStr) : {}

    if (nonSpecArgs.length === 1) {
      // plot(y)
      const trace: Record<string, any> = {
        type: traceType === 'bar' ? 'bar' : 'scatter',
        mode: lineSpec.mode || 'lines',
        ...this.extractVector('y', nonSpecArgs[0]),
      }
      if (lineSpec.dash) {
        trace.line = { dash: lineSpec.dash, color: lineSpec.color }
      } else if (lineSpec.color) {
        trace.line = { color: lineSpec.color }
      }
      if (lineSpec.marker) {
        trace.marker = { symbol: lineSpec.marker, color: lineSpec.color }
      }
      traces.push(trace)
    } else if (nonSpecArgs.length >= 2) {
      // plot(x, y, ...) or plot(x, y, x2, y2, ...)
      // Group pairs
      const pairs: { x: MatlabValue; y: MatlabValue }[] = []
      for (let i = 0; i < nonSpecArgs.length - 1; i += 2) {
        pairs.push({ x: nonSpecArgs[i], y: nonSpecArgs[i + 1] })
      }
      if (nonSpecArgs.length % 2 === 1) {
        // Odd number: last arg is y with auto x
        const last = nonSpecArgs[nonSpecArgs.length - 1]
        pairs.push({ x: null as any, y: last })
      }

      for (const pair of pairs) {
        const trace: Record<string, any> = {
          type: traceType === 'bar' ? 'bar' : 'scatter',
          mode: lineSpec.mode || 'lines',
        }
        if (pair.x) {
          Object.assign(trace, this.extractVector('x', pair.x))
        }
        Object.assign(trace, this.extractVector('y', pair.y))
        if (lineSpec.dash) {
          trace.line = { dash: lineSpec.dash, color: lineSpec.color }
        } else if (lineSpec.color) {
          trace.line = { color: lineSpec.color }
        }
        if (lineSpec.marker) {
          trace.marker = { symbol: lineSpec.marker, color: lineSpec.color }
        }
        traces.push(trace)
      }
    }

    return traces
  }

  private parseSurfArgs(args: MatlabValue[], traceType: string): Record<string, any> {
    if (args.length >= 3) {
      // surf(X, Y, Z) or surf(Z)
      const x = args[0]
      const y = args[1]
      const z = args[2]

      const to2D = (v: MatlabValue): number[][] => {
        if (isMatrix(v)) {
          const m = (v as any).data
          return m.toArray() as number[][]
        }
        return [[v as number]]
      }

      return {
        type: traceType,
        x: to2D(x),
        y: to2D(y),
        z: to2D(z),
        colorscale: 'Viridis',
      }
    } else if (args.length === 1) {
      // surf(Z)
      const z = args[0]
      const to2D = (v: MatlabValue): number[][] => {
        if (isMatrix(v)) {
          const m = (v as any).data
          return m.toArray() as number[][]
        }
        return [[v as number]]
      }

      return {
        type: traceType,
        z: to2D(z),
        colorscale: 'Viridis',
      }
    }

    return { type: traceType, z: [[0]], colorscale: 'Viridis' }
  }
}
