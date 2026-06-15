import { useState, useRef, useEffect, useCallback } from 'react'
import { useAppContext } from '../store/AppContext'
import type { PanelId } from '../store/AppContext'

interface MenuItem {
  label: string
  shortcut?: string
  action?: () => void
  divider?: boolean
  panel?: PanelId
}

interface MenuDef {
  label: string
  items: MenuItem[]
}

export default function MenuBar() {
  const { state, dispatch, togglePanel } = useAppContext()
  const [openMenu, setOpenMenu] = useState<number | null>(null)
  const menuBarRef = useRef<HTMLDivElement>(null)

  const menus: MenuDef[] = [
    {
      label: 'File',
      items: [
        { label: 'New', shortcut: 'Ctrl+N', action: () => dispatch({ type: 'NEW_FILE' }) },
        { label: 'Save', shortcut: 'Ctrl+S', action: () => {
          if (state.activeFileIdx >= 0) dispatch({ type: 'SAVE_FILE', index: state.activeFileIdx })
        }},
        { label: 'Save As...', action: () => {
          if (state.activeFileIdx >= 0) {
            const currentPath = state.openFiles[state.activeFileIdx]?.path ?? ''
            const name = currentPath.split('/').pop() || ''
            const newName = window.prompt('Save as:', name)
            if (newName) {
              const dir = currentPath.substring(0, currentPath.lastIndexOf('/'))
              const newPath = `${dir}/${newName}`
              dispatch({ type: 'SAVE_FILE_AS', index: state.activeFileIdx, newPath })
            }
          }
        }},
        { label: '', divider: true },
        { label: 'Close', shortcut: 'Ctrl+W', action: () => {
          if (state.activeFileIdx >= 0) dispatch({ type: 'CLOSE_FILE', index: state.activeFileIdx })
        }},
      ],
    },
    {
      label: 'Edit',
      items: [
        { label: 'Undo', shortcut: 'Ctrl+Z' },
        { label: 'Redo', shortcut: 'Ctrl+Y' },
        { label: '', divider: true },
        { label: 'Cut', shortcut: 'Ctrl+X' },
        { label: 'Copy', shortcut: 'Ctrl+C' },
        { label: 'Paste', shortcut: 'Ctrl+V' },
        { label: '', divider: true },
        { label: 'Find', shortcut: 'Ctrl+F' },
      ],
    },
    {
      label: 'View',
      items: [
        { label: 'Current Folder', panel: 'folder' },
        { label: 'Editor', panel: 'editor' },
        { label: 'Command Window', panel: 'command' },
        { label: 'Workspace', panel: 'workspace' },
      ],
    },
    {
      label: 'Desktop',
      items: [
        { label: 'Default Layout', action: () => {
          ;(['folder', 'editor', 'command', 'workspace'] as PanelId[]).forEach(p => {
            if (!state.panelVisibility[p]) togglePanel(p)
          })
        }},
      ],
    },
    {
      label: 'Help',
      items: [
        { label: 'MATLAB Online — Built with TypeScript + React' },
      ],
    },
  ]

  useEffect(() => {
    if (openMenu === null) return
    const handleClick = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [openMenu])

  const handleMenuClick = useCallback((idx: number) => {
    setOpenMenu(prev => prev === idx ? null : idx)
  }, [])

  const handleItemClick = useCallback((item: MenuItem) => {
    if (item.panel) {
      togglePanel(item.panel)
    }
    item.action?.()
    setOpenMenu(null)
  }, [togglePanel])

  return (
    <div className="menubar" ref={menuBarRef}>
      {menus.map((menu, idx) => (
        <div key={menu.label} className="menubar-item-wrapper">
          <div
            className={`menubar-item ${openMenu === idx ? 'active' : ''}`}
            onClick={() => handleMenuClick(idx)}
            onMouseEnter={() => { if (openMenu !== null) setOpenMenu(idx) }}
          >
            {menu.label}
          </div>
          {openMenu === idx && (
            <div className="menu-dropdown">
              {menu.items.map((item, i) =>
                item.divider ? (
                  <div key={i} className="menu-divider" />
                ) : (
                  <div
                    key={item.label}
                    className="menu-dropdown-item"
                    onClick={() => handleItemClick(item)}
                  >
                    <span className="menu-dropdown-label">
                      {item.panel && (
                        <span className="menu-check">{state.panelVisibility[item.panel] ? '✓' : ' '}</span>
                      )}
                      {item.label}
                    </span>
                    {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
                  </div>
                )
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
