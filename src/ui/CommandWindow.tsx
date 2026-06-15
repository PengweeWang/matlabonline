import { useState, useRef, useEffect, useCallback } from 'react'
import { useAppContext } from '../store/AppContext'

export default function CommandWindow() {
  const { state, executeCode } = useAppContext()
  const [input, setInput] = useState('')
  const [history, setHistory] = useState<string[]>([])
  const [historyIdx, setHistoryIdx] = useState(-1)
  const outputRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight
    }
  }, [state.commandEntries])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      const code = input.trim()
      if (code) {
        setHistory(prev => [...prev, code])
        setHistoryIdx(-1)
        executeCode(code)
        setInput('')
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (history.length === 0) return
      const newIdx = historyIdx === -1 ? history.length - 1 : Math.max(0, historyIdx - 1)
      setHistoryIdx(newIdx)
      setInput(history[newIdx])
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyIdx === -1) return
      const newIdx = historyIdx + 1
      if (newIdx >= history.length) {
        setHistoryIdx(-1)
        setInput('')
      } else {
        setHistoryIdx(newIdx)
        setInput(history[newIdx])
      }
    }
  }

  return (
    <div className="command-panel">
      <div className="command-output" ref={outputRef}>
        {state.commandEntries.map((entry, i) => (
          <div key={i} className={
            entry.type === 'error' ? 'output-error' :
            entry.type === 'input' ? 'output-text' : 'output-value'
          }>
            {entry.type === 'input' && <span className="command-prompt">&gt;&gt; </span>}
            {entry.text}
          </div>
        ))}
        <div className="command-line">
          <span className="command-prompt">&gt;&gt; </span>
          <textarea
            className="command-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            spellCheck={false}
            placeholder="Enter MATLAB command..."
          />
        </div>
      </div>
    </div>
  )
}
