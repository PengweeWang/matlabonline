import { useCallback, useEffect } from 'react'
import { DockviewReact } from 'dockview-react'
import type { DockviewReadyEvent, IDockviewPanelProps } from 'dockview-core'
import 'dockview-react/dist/styles/dockview.css'
import { AppProvider, useAppContext } from './store/AppContext'
import MenuBar from './ui/MenuBar'
import Toolbar from './ui/Toolbar'
import CurrentFolder from './ui/CurrentFolder'
import EditorPanel from './ui/EditorPanel'
import CommandWindow from './ui/CommandWindow'
import Workspace from './ui/Workspace'
import VariableViewer from './ui/VariableViewer'
import FigureWindow from './ui/FigureWindow'

// Panel wrapper that provides AppContext to dockview panels
function DockPanel({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <div className="dock-panel-wrapper">
      <div className="dock-panel-header">{title}</div>
      <div className="dock-panel-body">{children}</div>
    </div>
  )
}

// Components registered with dockview
function FolderPanel(_props: IDockviewPanelProps) {
  return (
    <DockPanel title="Current Folder">
      <CurrentFolder />
    </DockPanel>
  )
}

function EditorDockPanel(_props: IDockviewPanelProps) {
  return (
    <DockPanel title="Editor">
      <EditorPanel />
    </DockPanel>
  )
}

function CommandDockPanel(_props: IDockviewPanelProps) {
  return (
    <DockPanel title="Command Window">
      <CommandWindow />
    </DockPanel>
  )
}

function WorkspacePanel(_props: IDockviewPanelProps) {
  return (
    <DockPanel title="Workspace">
      <Workspace />
    </DockPanel>
  )
}

const components = {
  folder: FolderPanel,
  editor: EditorDockPanel,
  command: CommandDockPanel,
  workspace: WorkspacePanel,
  variableViewer: VariableViewer,
  figureWindow: FigureWindow,
}

function AppLayout() {
  const { state, setDockviewApi, dispatch } = useAppContext()

  // Global keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey
      if (ctrl && e.key === 's') {
        e.preventDefault()
        if (state.activeFileIdx >= 0) {
          dispatch({ type: 'SAVE_FILE', index: state.activeFileIdx })
        }
      } else if (ctrl && e.key === 'n') {
        e.preventDefault()
        dispatch({ type: 'NEW_FILE' })
      } else if (ctrl && e.key === 'w') {
        e.preventDefault()
        if (state.activeFileIdx >= 0) {
          dispatch({ type: 'CLOSE_FILE', index: state.activeFileIdx })
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [state.activeFileIdx, dispatch])

  const onReady = useCallback((event: DockviewReadyEvent) => {
    const { api } = event
    setDockviewApi(api)

    // Sync panel visibility when panels are closed via dockview UI
    api.onDidRemovePanel((e) => {
      const panelId = e.id as string
      if (['folder', 'editor', 'command', 'workspace'].includes(panelId)) {
        dispatch({ type: 'SET_PANEL_VISIBLE', panel: panelId as any, visible: false })
      }
      // Clean up figure from PlotManager when figure panel is closed
      if (panelId.startsWith('figure_')) {
        const figureId = parseInt(panelId.slice(7), 10)
        if (!isNaN(figureId)) {
          state.plotManager.removeFigure(figureId)
        }
      }
    })

    // Add editor in the center
    api.addPanel({
      id: 'editor',
      component: 'editor',
      title: 'Editor',
    })

    // Add folder panel to the left (narrow)
    api.addPanel({
      id: 'folder',
      component: 'folder',
      title: 'Current Folder',
      position: { referencePanel: 'editor', direction: 'left' },
      initialWidth: 220,
    })

    // Add workspace to the right (medium)
    api.addPanel({
      id: 'workspace',
      component: 'workspace',
      title: 'Workspace',
      position: { referencePanel: 'editor', direction: 'right' },
      initialWidth: 280,
    })

    // Add command window below editor (within center column)
    api.addPanel({
      id: 'command',
      component: 'command',
      title: 'Command Window',
      position: { referencePanel: 'editor', direction: 'below' },
      initialHeight: 250,
    })
  }, [setDockviewApi, dispatch, state.plotManager])

  return (
    <div className="app">
      <MenuBar />
      <Toolbar />
      <div className="main-area">
        <DockviewReact
          className="dockview-theme-matlab"
          onReady={onReady}
          components={components}
        />
      </div>
      <StatusBar />
    </div>
  )
}

function StatusBar() {
  const { state } = useAppContext()
  return (
    <div className="statusbar">
      <span className="statusbar-left">{state.status}</span>
      <span className="statusbar-right">
        <span>{state.variables.size} variables</span>
        <span>UTF-8</span>
        <span>MATLAB</span>
      </span>
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <AppLayout />
    </AppProvider>
  )
}
