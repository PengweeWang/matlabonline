import { createContext, useContext, useReducer, useCallback, useMemo, useRef, type ReactNode } from 'react'
import { VirtualFS, type FileEntry } from '../filesystem/VirtualFS'
import { Evaluator } from '../interpreter/evaluator'
import { tokenize } from '../interpreter/lexer'
import { parse } from '../interpreter/parser'
import { PlotManager } from '../engine/PlotManager'
import type { MatlabValue } from '../engine/mathEngine'
import type { DockviewApi } from 'dockview-core'

// === Types ===

export interface OpenFile {
  path: string
  content: string
  modified: boolean
}

export interface CommandEntry {
  type: 'input' | 'output' | 'error'
  text: string
}

export type PanelId = 'folder' | 'editor' | 'command' | 'workspace'

interface AppState {
  fs: VirtualFS
  evaluator: Evaluator
  plotManager: PlotManager
  currentPath: string
  openFiles: OpenFile[]
  activeFileIdx: number
  commandEntries: CommandEntry[]
  variables: Map<string, MatlabValue>
  status: string
  panelVisibility: Record<PanelId, boolean>
}

// === Actions ===

type Action =
  | { type: 'OPEN_FILE'; path: string }
  | { type: 'CLOSE_FILE'; index: number }
  | { type: 'SET_ACTIVE'; index: number }
  | { type: 'UPDATE_CONTENT'; index: number; content: string }
  | { type: 'SAVE_FILE'; index: number }
  | { type: 'SAVE_FILE_AS'; index: number; newPath: string }
  | { type: 'SET_MODIFIED'; index: number; modified: boolean }
  | { type: 'SET_CURRENT_PATH'; path: string }
  | { type: 'ADD_COMMAND_ENTRY'; entry: CommandEntry }
  | { type: 'CLEAR_COMMAND' }
  | { type: 'SET_STATUS'; status: string }
  | { type: 'SET_VARIABLES'; variables: Map<string, MatlabValue> }
  | { type: 'TOGGLE_PANEL'; panel: PanelId }
  | { type: 'SET_PANEL_VISIBLE'; panel: PanelId; visible: boolean }
  | { type: 'NEW_FILE' }

// === Reducer ===

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'OPEN_FILE': {
      const existing = state.openFiles.findIndex(f => f.path === action.path)
      if (existing >= 0) {
        return { ...state, activeFileIdx: existing }
      }
      const content = state.fs.readFile(action.path)
      return {
        ...state,
        openFiles: [...state.openFiles, { path: action.path, content, modified: false }],
        activeFileIdx: state.openFiles.length,
      }
    }

    case 'CLOSE_FILE': {
      const newFiles = state.openFiles.filter((_, i) => i !== action.index)
      let newActive = state.activeFileIdx
      if (action.index <= state.activeFileIdx) {
        newActive = Math.max(0, state.activeFileIdx - 1)
      }
      if (newFiles.length === 0) {
        newActive = -1
      }
      return { ...state, openFiles: newFiles, activeFileIdx: newActive }
    }

    case 'SET_ACTIVE':
      return { ...state, activeFileIdx: action.index }

    case 'UPDATE_CONTENT': {
      const newFiles = [...state.openFiles]
      newFiles[action.index] = { ...newFiles[action.index], content: action.content, modified: true }
      return { ...state, openFiles: newFiles }
    }

    case 'SAVE_FILE': {
      const file = state.openFiles[action.index]
      if (!file) return state
      state.fs.writeFile(file.path, file.content)
      const newFiles = [...state.openFiles]
      newFiles[action.index] = { ...newFiles[action.index], modified: false }
      return { ...state, openFiles: newFiles }
    }

    case 'SAVE_FILE_AS': {
      const file = state.openFiles[action.index]
      if (!file) return state
      state.fs.writeFile(action.newPath, file.content)
      const newFiles = [...state.openFiles]
      newFiles[action.index] = { path: action.newPath, content: file.content, modified: false }
      return { ...state, openFiles: newFiles }
    }

    case 'SET_MODIFIED': {
      const newFiles = [...state.openFiles]
      newFiles[action.index] = { ...newFiles[action.index], modified: action.modified }
      return { ...state, openFiles: newFiles }
    }

    case 'SET_CURRENT_PATH':
      return { ...state, currentPath: action.path }

    case 'ADD_COMMAND_ENTRY':
      return { ...state, commandEntries: [...state.commandEntries, action.entry] }

    case 'CLEAR_COMMAND':
      return { ...state, commandEntries: [] }

    case 'SET_STATUS':
      return { ...state, status: action.status }

    case 'SET_VARIABLES':
      return { ...state, variables: action.variables }

    case 'TOGGLE_PANEL':
      return { ...state, panelVisibility: { ...state.panelVisibility, [action.panel]: !state.panelVisibility[action.panel] } }

    case 'SET_PANEL_VISIBLE':
      return { ...state, panelVisibility: { ...state.panelVisibility, [action.panel]: action.visible } }

    case 'NEW_FILE': {
      const timestamp = Date.now()
      const path = `/untitled_${timestamp}.m`
      state.fs.writeFile(path, '')
      return {
        ...state,
        openFiles: [...state.openFiles, { path, content: '', modified: true }],
        activeFileIdx: state.openFiles.length,
      }
    }

    default:
      return state
  }
}

// === Context ===

interface AppContextType {
  state: AppState
  dispatch: React.Dispatch<Action>
  executeCode: (source: string) => void
  runCurrentFile: () => void
  updateVariables: () => void
  setDockviewApi: (api: DockviewApi) => void
  togglePanel: (panel: PanelId) => void
  openVariableViewer: (name: string, value: MatlabValue) => void
  openFigureWindow: (figureId: number) => void
}

const AppContext = createContext<AppContextType | null>(null)

export function useAppContext(): AppContextType {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useAppContext must be used within AppProvider')
  return ctx
}

// === Provider ===

// Mapping from PanelId to dockview panel ID
const PANEL_ID_MAP: Record<PanelId, string> = {
  folder: 'folder',
  editor: 'editor',
  command: 'command',
  workspace: 'workspace',
}

export function AppProvider({ children }: { children: ReactNode }) {
  const fs = useMemo(() => new VirtualFS(), [])

  const fileResolver = useCallback((path: string): string | null => {
    try {
      return fs.readFile(path)
    } catch {
      return null
    }
  }, [fs])

  const dockviewApiRef = useRef<DockviewApi | null>(null)
  const plotManagerRef = useRef<PlotManager | null>(null)
  const figCounterRef = useRef(0)

  const openFigureWindow = useCallback((figureId: number) => {
    const api = dockviewApiRef.current
    if (!api) return
    const id = `figure_${figureId}`
    if (api.getPanel(id)) {
      api.getPanel(id)!.api.setActive()
      return
    }
    figCounterRef.current++
    api.addPanel({
      id,
      component: 'figureWindow',
      title: `Figure ${figureId}`,
      params: { plotManager: plotManagerRef.current, figureId },
      floating: {
        position: {
          left: 100 + figCounterRef.current * 30,
          top: 100 + figCounterRef.current * 30,
        },
        width: 560,
        height: 420,
      },
    })
  }, [])

  const plotManager = useMemo(() => new PlotManager(openFigureWindow), [openFigureWindow])
  plotManagerRef.current = plotManager

  const evaluator = useMemo(() => {
    const eval_ = new Evaluator(() => {}, fileResolver, plotManager)
    return eval_
  }, [fileResolver, plotManager])

  const setDockviewApi = useCallback((api: DockviewApi) => {
    dockviewApiRef.current = api
  }, [])

  const PANEL_DEFAULTS: Record<PanelId, { component: string; title: string }> = {
    folder: { component: 'folder', title: 'Current Folder' },
    editor: { component: 'editor', title: 'Editor' },
    command: { component: 'command', title: 'Command Window' },
    workspace: { component: 'workspace', title: 'Workspace' },
  }

  const togglePanel = useCallback((panel: PanelId) => {
    const api = dockviewApiRef.current
    if (!api) return

    const dvId = PANEL_ID_MAP[panel]
    const existing = api.getPanel(dvId)

    if (existing) {
      existing.api.close()
      dispatch({ type: 'SET_PANEL_VISIBLE', panel, visible: false })
    } else {
      const defaults = PANEL_DEFAULTS[panel]
      api.addPanel({
        id: dvId,
        component: defaults.component,
        title: defaults.title,
      })
      dispatch({ type: 'SET_PANEL_VISIBLE', panel, visible: true })
    }
  }, [])

  const varWindowCounterRef = useRef(0)

  const openVariableViewer = useCallback((name: string, value: MatlabValue) => {
    const api = dockviewApiRef.current
    if (!api) return

    // Check if a panel for this variable already exists
    const existingId = `var_${name}`
    const existing = api.getPanel(existingId)
    if (existing) {
      existing.api.setActive()
      return
    }

    varWindowCounterRef.current++
    api.addPanel({
      id: existingId,
      component: 'variableViewer',
      title: name,
      params: { varName: name, varValue: value },
      floating: {
        position: {
          left: 80 + varWindowCounterRef.current * 30,
          top: 80 + varWindowCounterRef.current * 30,
        },
        width: 480,
        height: 360,
      },
    })
  }, [])

  const [state, dispatch] = useReducer(reducer, {
    fs,
    evaluator,
    plotManager,
    currentPath: '/',
    openFiles: [],
    activeFileIdx: -1,
    commandEntries: [
      { type: 'output', text: 'Welcome to MATLAB Online.' },
    ],
    variables: new Map(),
    status: 'Ready',
    panelVisibility: { folder: true, editor: true, command: true, workspace: true },
  })

  const updateVariables = useCallback(() => {
    const vars = evaluator.getVariables()
    dispatch({ type: 'SET_VARIABLES', variables: new Map(vars) })
  }, [evaluator])

  const executeCode = useCallback((source: string) => {
    dispatch({ type: 'ADD_COMMAND_ENTRY', entry: { type: 'input', text: source } })

    const trimmed = source.trim()

    // Handle special commands
    if (trimmed === 'clc') {
      dispatch({ type: 'CLEAR_COMMAND' })
      dispatch({ type: 'SET_STATUS', status: 'Ready' })
      return
    }
    if (trimmed === 'clear') {
      evaluator.clearUserVariables()
      updateVariables()
      dispatch({ type: 'SET_STATUS', status: 'Ready' })
      return
    }

    dispatch({ type: 'SET_STATUS', status: 'Running...' })

    try {
      // If input looks like a bare filename (no spaces, no operators), try to resolve as .m file
      let codeToRun = source

      if (/^[a-zA-Z_]\w*(\.m)?$/.test(trimmed)) {
        // It's a bare identifier — could be a script file
        const varNames = evaluator.getVariables()
        const isVariable = varNames.has(trimmed)
        const isVariableNoExt = trimmed.endsWith('.m') ? varNames.has(trimmed.slice(0, -2)) : false

        if (!isVariable && !isVariableNoExt) {
          // Not a variable, try resolving as a file
          let filename = trimmed
          if (!filename.endsWith('.m')) filename = filename + '.m'

          let content: string | null = null
          if (fs.exists('/' + filename)) {
            content = fs.readFile('/' + filename)
          } else if (fs.exists('/scripts/' + filename)) {
            content = fs.readFile('/scripts/' + filename)
          }

          if (content !== null) {
            codeToRun = content
          }
        }
      }

      const tokens = tokenize(codeToRun)
      const program = parse(tokens)

      const outputBuffer: string[] = []
      evaluator.setOutputCallback((text: string) => {
        outputBuffer.push(text)
      })

      let executionError: any = null
      try {
        evaluator.execute(program)
      } catch (e) {
        executionError = e
      } finally {
        evaluator.setOutputCallback(() => {})
        for (const text of outputBuffer) {
          dispatch({ type: 'ADD_COMMAND_ENTRY', entry: { type: 'output', text } })
        }
      }

      updateVariables()

      if (executionError) {
        dispatch({ type: 'ADD_COMMAND_ENTRY', entry: { type: 'error', text: executionError.message } })
        dispatch({ type: 'SET_STATUS', status: 'Error' })
      } else {
        dispatch({ type: 'SET_STATUS', status: 'Ready' })
      }
    } catch (err: any) {
      dispatch({ type: 'ADD_COMMAND_ENTRY', entry: { type: 'error', text: err.message } })
      dispatch({ type: 'SET_STATUS', status: 'Error' })
    }
  }, [evaluator, updateVariables, fs])

  const runCurrentFile = useCallback(() => {
    const file = state.openFiles[state.activeFileIdx]
    if (!file) return

    // Save file first if modified
    if (file.modified) {
      dispatch({ type: 'SAVE_FILE', index: state.activeFileIdx })
    }

    // Execute by filename
    dispatch({ type: 'ADD_COMMAND_ENTRY', entry: { type: 'input', text: `run('${file.path}')` } })
    dispatch({ type: 'SET_STATUS', status: 'Running...' })

    try {
      const outputBuffer: string[] = []
      evaluator.setOutputCallback((text: string) => {
        outputBuffer.push(text)
      })

      let executionError: any = null
      try {
        evaluator.runFile(file.path)
      } catch (e) {
        executionError = e
      } finally {
        evaluator.setOutputCallback(() => {})
        for (const text of outputBuffer) {
          dispatch({ type: 'ADD_COMMAND_ENTRY', entry: { type: 'output', text } })
        }
      }

      updateVariables()

      if (executionError) {
        dispatch({ type: 'ADD_COMMAND_ENTRY', entry: { type: 'error', text: executionError.message } })
        dispatch({ type: 'SET_STATUS', status: 'Error' })
      } else {
        dispatch({ type: 'SET_STATUS', status: 'Ready' })
      }
    } catch (err: any) {
      dispatch({ type: 'ADD_COMMAND_ENTRY', entry: { type: 'error', text: err.message } })
      dispatch({ type: 'SET_STATUS', status: 'Error' })
    }
  }, [state.openFiles, state.activeFileIdx, evaluator, updateVariables])

  return (
    <AppContext.Provider value={{ state, dispatch, executeCode, runCurrentFile, updateVariables, setDockviewApi, togglePanel, openVariableViewer, openFigureWindow }}>
      {children}
    </AppContext.Provider>
  )
}
