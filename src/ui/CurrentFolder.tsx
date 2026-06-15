import { useState, useCallback, useRef, useEffect } from 'react'
import { useAppContext } from '../store/AppContext'

type InlineMode = null | { type: 'file' } | { type: 'folder' } | { type: 'rename'; oldPath: string }

export default function CurrentFolder() {
  const { state, dispatch } = useAppContext()
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [inlineMode, setInlineMode] = useState<InlineMode>(null)
  const [inlineValue, setInlineValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const entries = state.fs.listDir(state.currentPath)

  useEffect(() => {
    if (inlineMode && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [inlineMode])

  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(null), 3000)
    return () => clearTimeout(t)
  }, [error])

  // F2 to rename selected file
  useEffect(() => {
    const el = listRef.current
    if (!el) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'F2' && selectedFile && !inlineMode) {
        e.preventDefault()
        startRename(selectedFile)
      }
      if (e.key === 'Delete' && selectedFile && !inlineMode) {
        e.preventDefault()
        handleDelete()
      }
    }
    el.addEventListener('keydown', handler)
    return () => el.removeEventListener('keydown', handler)
  })

  const handleDoubleClick = useCallback((path: string, isDir: boolean) => {
    if (isDir) {
      dispatch({ type: 'SET_CURRENT_PATH', path })
    } else {
      dispatch({ type: 'OPEN_FILE', path })
    }
  }, [dispatch])

  const startNewFile = useCallback(() => {
    setInlineMode({ type: 'file' })
    setInlineValue('untitled.m')
    setError(null)
  }, [])

  const startNewFolder = useCallback(() => {
    setInlineMode({ type: 'folder' })
    setInlineValue('')
    setError(null)
  }, [])

  const startRename = useCallback((path: string) => {
    const name = path.split('/').pop() || ''
    setInlineMode({ type: 'rename', oldPath: path })
    setInlineValue(name)
    setError(null)
  }, [])

  const commitInline = useCallback(() => {
    const name = inlineValue.trim()
    if (!name) {
      setInlineMode(null)
      return
    }

    if (inlineMode?.type === 'rename') {
      // Rename
      const dir = inlineMode.oldPath.substring(0, inlineMode.oldPath.lastIndexOf('/'))
      const newPath = `${dir}/${name}`
      if (newPath !== inlineMode.oldPath) {
        if (state.fs.exists(newPath)) {
          setError(`"${name}" already exists`)
          return
        }
        state.fs.rename(inlineMode.oldPath, newPath)
        // Update open files if the renamed file is open
        const openIdx = state.openFiles.findIndex(f => f.path === inlineMode.oldPath)
        if (openIdx >= 0) {
          dispatch({ type: 'SAVE_FILE_AS', index: openIdx, newPath })
        }
        if (selectedFile === inlineMode.oldPath) {
          setSelectedFile(newPath)
        }
      }
    } else if (inlineMode?.type === 'file') {
      const basePath = state.currentPath === '/' ? '' : state.currentPath
      const path = `${basePath}/${name}`
      if (state.fs.exists(path)) {
        setError(`"${name}" already exists`)
        return
      }
      state.fs.writeFile(path, '')
      dispatch({ type: 'OPEN_FILE', path })
    } else if (inlineMode?.type === 'folder') {
      const basePath = state.currentPath === '/' ? '' : state.currentPath
      const path = `${basePath}/${name}`
      if (state.fs.exists(path)) {
        setError(`"${name}" already exists`)
        return
      }
      state.fs.mkdir(path)
    }

    setInlineMode(null)
    setInlineValue('')
  }, [inlineValue, inlineMode, state.fs, state.currentPath, state.openFiles, selectedFile, dispatch])

  const cancelInline = useCallback(() => {
    setInlineMode(null)
    setInlineValue('')
  }, [])

  const handleDelete = useCallback(() => {
    if (!selectedFile) return
    try {
      state.fs.deleteFile(selectedFile)
      setSelectedFile(null)
    } catch (e: any) {
      setError(e.message)
    }
  }, [selectedFile, state.fs])

  const handleNavigateUp = useCallback(() => {
    const parts = state.currentPath.split('/').filter(Boolean)
    parts.pop()
    dispatch({ type: 'SET_CURRENT_PATH', path: '/' + parts.join('/') })
  }, [state.currentPath, dispatch])

  const handleRefresh = useCallback(() => {
    dispatch({ type: 'SET_CURRENT_PATH', path: state.currentPath })
  }, [state.currentPath, dispatch])

  const isRenaming = (entryPath: string) =>
    inlineMode?.type === 'rename' && inlineMode.oldPath === entryPath

  return (
    <div className="folder-panel" ref={listRef} tabIndex={0}>
      <div className="folder-toolbar">
        <button className="folder-btn" title="Go Up" onClick={handleNavigateUp}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M8 3L3 8h3v5h4V8h3L8 3z"/></svg>
        </button>
        <button className="folder-btn" title="Refresh" onClick={handleRefresh}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M13.5 8c0 3-2.5 5.5-5.5 5.5S2.5 11 2.5 8 5 2.5 8 2.5c1.7 0 3.2.8 4.2 2H10V6h4v4h-1.5V8H11c-.8-1.8-2.5-3-4.5-3C5.7 5 3.5 7.2 3.5 10s2.2 5 5 5 5-2.2 5-5H13.5z"/></svg>
        </button>
        <div className="folder-separator" />
        <button className="folder-btn" title="New File" onClick={startNewFile}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M9.5 0L12 2.5V14H2V0h7.5zM10 1H3v12h8V3.5L10 1z"/></svg>
        </button>
        <button className="folder-btn" title="New Folder" onClick={startNewFolder}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M14 4H7L5 2H0v12h14V4zM1 3h3.5l2 2H13v7H1V3z"/></svg>
        </button>
        <button className="folder-btn" title="Rename (F2)" onClick={() => selectedFile && startRename(selectedFile)} disabled={!selectedFile}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M12.1 1.9a1 1 0 011.4 0l.6.6a1 1 0 010 1.4L5.3 12.7l-3 .8.8-3L12.1 1.9z"/></svg>
        </button>
        <button className="folder-btn" title="Delete" onClick={handleDelete} disabled={!selectedFile}>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M5 1v1H1v2h12V2h-4V1H5zM2 5l1 9h8l1-9H2z"/></svg>
        </button>
      </div>

      <div className="folder-path-bar">
        <span className="folder-path">{state.currentPath}</span>
      </div>

      {error && (
        <div className="folder-error">{error}</div>
      )}

      {/* New file/folder inline input at top */}
      {inlineMode && inlineMode.type !== 'rename' && (
        <div className="folder-inline-input">
          <span className="folder-inline-icon">
            {inlineMode.type === 'file' ? (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="#858585"><path d="M9.5 0L12 2.5V14H2V0h7.5zM10 1H3v12h8V3.5L10 1z"/></svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="#e8a838"><path d="M14 4H7L5 2H0v12h14V4z"/></svg>
            )}
          </span>
          <input
            ref={inputRef}
            className="folder-inline-field"
            value={inlineValue}
            onChange={(e) => setInlineValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitInline()
              if (e.key === 'Escape') cancelInline()
            }}
            onBlur={commitInline}
            placeholder={inlineMode.type === 'file' ? 'filename.m' : 'folder name'}
          />
        </div>
      )}

      <div className="folder-list">
        {entries.map(entry => (
          <div
            key={entry.path}
            className={`folder-entry ${selectedFile === entry.path ? 'selected' : ''}`}
            onClick={() => setSelectedFile(entry.path)}
            onDoubleClick={() => handleDoubleClick(entry.path, entry.type === 'directory')}
          >
            <span className="folder-entry-icon">
              {entry.type === 'directory' ? (
                <svg width="14" height="14" viewBox="0 0 16 16" fill="#e8a838"><path d="M14 4H7L5 2H0v12h14V4z"/></svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 16 16" fill="#858585"><path d="M9.5 0L12 2.5V14H2V0h7.5zM10 1H3v12h8V3.5L10 1z"/></svg>
              )}
            </span>
            {isRenaming(entry.path) ? (
              <input
                ref={inputRef}
                className="folder-rename-field"
                value={inlineValue}
                onChange={(e) => setInlineValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitInline()
                  if (e.key === 'Escape') cancelInline()
                }}
                onBlur={commitInline}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <span className="folder-entry-name">{entry.name}</span>
            )}
          </div>
        ))}
        {entries.length === 0 && !inlineMode && (
          <div className="folder-empty">Empty folder</div>
        )}
      </div>
    </div>
  )
}
