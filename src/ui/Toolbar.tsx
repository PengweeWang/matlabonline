import { useAppContext } from '../store/AppContext'

export default function Toolbar() {
  const { state, dispatch, runCurrentFile } = useAppContext()

  const handleSave = () => {
    if (state.activeFileIdx >= 0) {
      dispatch({ type: 'SAVE_FILE', index: state.activeFileIdx })
    }
  }

  const activeFile = state.openFiles[state.activeFileIdx]

  return (
    <div className="toolbar">
      <div className="toolbar-group">
        <button className="toolbar-btn" title="New File (Ctrl+N)" onClick={() => dispatch({ type: 'NEW_FILE' })}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M9.5 0L12 2.5V14H2V0h7.5zM10 1H3v12h8V3.5L10 1z"/><path d="M11 2l2 2h-2V2z"/></svg>
        </button>
        <button className="toolbar-btn" title="Open File (Ctrl+O)" disabled>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M1 3l4-3h10v13H1V3zm1 1v9h10V5H7L6 4H2z"/></svg>
        </button>
        <button className="toolbar-btn" title="Save (Ctrl+S)" onClick={handleSave}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M13 0H1C.4 0 0 .4 0 1v14c0 .6.4 1 1 1h14c.6 0 1-.4 1-1V4l-3-4zM3 1h8v3H3V1zm9 14H3V9h9v6zm1-10V4l-2-2v3H3V2h7v2h3z"/></svg>
        </button>
      </div>

      <div className="toolbar-separator" />

      <div className="toolbar-group">
        <button className="toolbar-btn run" title="Run (Ctrl+Enter)" onClick={runCurrentFile}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2l10 6-10 6V2z"/></svg>
          <span>Run</span>
        </button>
      </div>

      <div className="toolbar-separator" />

      <div className="toolbar-breadcrumb">
        <span className="breadcrumb-path">{activeFile ? activeFile.path : 'No file open'}</span>
      </div>

      <div style={{ flex: 1 }} />

      <div className="toolbar-group">
        <span className="toolbar-hint">Ctrl+Enter to run</span>
      </div>
    </div>
  )
}
