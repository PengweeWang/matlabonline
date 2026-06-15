interface Tab {
  id: string
  label: string
  modified?: boolean
}

interface TabBarProps {
  tabs: Tab[]
  activeId: string | null
  onSelect: (id: string) => void
  onClose?: (id: string) => void
}

export default function TabBar({ tabs, activeId, onSelect, onClose }: TabBarProps) {
  if (tabs.length === 0) return null

  return (
    <div className="tab-bar">
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className={`tab ${tab.id === activeId ? 'tab-active' : ''}`}
          onClick={() => onSelect(tab.id)}
        >
          <span className="tab-label">
            {tab.modified ? `*${tab.label}` : tab.label}
          </span>
          {onClose && tabs.length > 1 && (
            <span
              className="tab-close"
              onClick={(e) => { e.stopPropagation(); onClose(tab.id) }}
            >
              ×
            </span>
          )}
        </div>
      ))}
    </div>
  )
}
