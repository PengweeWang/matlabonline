import { useCallback, useRef, useEffect } from 'react'
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightSpecialChars } from '@codemirror/view'
import { EditorState, type Extension } from '@codemirror/state'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { StreamLanguage, HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search'
import { autocompletion, closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { lintKeymap } from '@codemirror/lint'
import { useAppContext } from '../store/AppContext'
import TabBar from './window/TabBar'

const matlabStreamParser = {
  startState(): { inBlockComment: boolean } {
    return { inBlockComment: false }
  },

  token(stream: any, state: any): string | null {
    if (state.inBlockComment) {
      if (stream.match(/%\}/)) {
        state.inBlockComment = false
        return 'comment'
      }
      stream.next()
      return 'comment'
    }

    if (stream.eatSpace()) return null

    if (stream.match(/%\{/)) {
      state.inBlockComment = true
      return 'comment'
    }

    if (stream.match(/%.*/)) return 'comment'
    if (stream.match(/'([^']|'')*'/)) return 'string'
    if (stream.match(/"([^"]|"")*"/)) return 'string'
    if (stream.match(/0[xX][0-9a-fA-F]+/)) return 'number'
    if (stream.match(/(\d+\.?\d*|\.\d+)([eE][\-+]?\d+)?[ij]?/)) return 'number'

    if (stream.match(/\.\*|\.\/\.|\.\\\.|\.\^|.'/)) return 'operator'
    if (stream.match(/==|~=|<=|>=|&&|~=|\|\|/)) return 'operator'
    if (stream.match(/[+\-*/\\^&|~<>=;:,.@]/)) return 'operator'
    if (stream.match(/[(){}\[\]]/)) return 'bracket'

    if (stream.match(/[a-zA-Z_]\w*/)) {
      const word = stream.current()
      const keywords = [
        'if', 'elseif', 'else', 'end', 'for', 'while',
        'switch', 'case', 'otherwise', 'break', 'continue',
        'function', 'return', 'try', 'catch',
        'global', 'persistent', 'parfor',
      ]
      if (keywords.includes(word)) return 'keyword'

      const builtins = [
        'zeros', 'ones', 'eye', 'linspace', 'colon',
        'size', 'length', 'numel', 'reshape', 'transpose',
        'diag', 'triu', 'tril', 'sum', 'prod', 'max', 'min',
        'sort', 'find', 'abs', 'sign', 'floor', 'ceil', 'round', 'fix',
        'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2',
        'exp', 'log', 'log10', 'log2', 'sqrt',
        'mod', 'rem', 'inv', 'det', 'norm', 'eig',
        'disp', 'fprintf', 'sprintf', 'num2str', 'str2num',
        'strcat', 'strcmp', 'strrep',
        'plot', 'subplot', 'xlabel', 'ylabel', 'title', 'legend',
        'figure', 'hold', 'grid', 'xlim', 'ylim',
        'isnumeric', 'ischar', 'isstring', 'iscell', 'isstruct',
        'ismatrix', 'isscalar', 'isvector', 'isempty',
        'cell', 'struct', 'fieldnames', 'isfield',
        'path', 'addpath', 'rmpath',
        'pi', 'inf', 'NaN', 'eps', 'true', 'false',
      ]
      if (builtins.includes(word)) return 'typeName'
      return 'variableName'
    }

    stream.next()
    return null
  },
}

const matlabLanguage = StreamLanguage.define(matlabStreamParser)

const matlabHighlightStyle = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.comment, color: '#6a9955', fontStyle: 'italic' },
  { tag: tags.string, color: '#ce9178' },
  { tag: tags.number, color: '#b5cea8' },
  { tag: tags.keyword, color: '#569cd6' },
  { tag: tags.operator, color: '#d4d4d4' },
  { tag: tags.variableName, color: '#9cdcfe' },
  { tag: tags.typeName, color: '#dcdcaa' },
  { tag: tags.bracket, color: '#d4d4d4' },
  { tag: tags.bool, color: '#569cd6' },
]))

const matlabTheme = EditorView.theme({
  '&': {
    backgroundColor: '#1e1e1e',
    color: '#cccccc',
    fontSize: '14px',
    fontFamily: "'Cascadia Code', 'Fira Code', Consolas, monospace",
    height: '100%',
    width: '100%',
  },
  '.cm-content': {
    caretColor: '#569cd6',
    padding: '8px 0',
  },
  '.cm-cursor, .cm-dropCursor': {
    borderLeftColor: '#569cd6',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: '#264f78',
  },
  '.cm-activeLine': {
    backgroundColor: '#2a2a2a',
  },
  '.cm-scroller': {
    overflow: 'auto',
  },
  '.cm-gutters': {
    backgroundColor: '#1e1e1e',
    color: '#858585',
    border: 'none',
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#2a2a2a',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    padding: '0 8px 0 4px',
    minWidth: '32px',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '.cm-matchingBracket': {
    backgroundColor: '#3a3d41',
    outline: '1px solid #888',
  },
}, { dark: true })

// Reusable CodeMirror editor for a single file
function CodeMirrorInstance({ code, onChange, onRun }: { code: string; onChange: (v: string) => void; onRun: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  const onRunRef = useRef(onRun)
  onChangeRef.current = onChange
  onRunRef.current = onRun

  useEffect(() => {
    if (!containerRef.current) return

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onChangeRef.current(update.state.doc.toString())
      }
    })

    const runKeymap = keymap.of([{
      key: 'Ctrl-Enter',
      run: () => { onRunRef.current(); return true },
    }, {
      key: 'Cmd-Enter',
      run: () => { onRunRef.current(); return true },
    }])

    const state = EditorState.create({
      doc: code,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        highlightSpecialChars(),
        history(),
        highlightSelectionMatches(),
        closeBrackets(),
        autocompletion(),
        matlabLanguage,
        matlabHighlightStyle,
        matlabTheme,
        runKeymap,
        updateListener,
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...closeBracketsKeymap,
          ...searchKeymap,
          ...lintKeymap,
          indentWithTab,
        ]),
        EditorView.lineWrapping,
      ],
    })

    const view = new EditorView({ state, parent: containerRef.current })
    viewRef.current = view
    view.focus()

    return () => { view.destroy(); viewRef.current = null }
  }, [])

  return <div className="editor-instance" ref={containerRef} />
}

export default function EditorPanel() {
  const { state, dispatch, runCurrentFile } = useAppContext()

  const tabs = state.openFiles.map((f, i) => ({
    id: String(i),
    label: f.path.split('/').pop() || f.path,
    modified: f.modified,
  }))

  const handleSelect = useCallback((id: string) => {
    dispatch({ type: 'SET_ACTIVE', index: Number(id) })
  }, [dispatch])

  const handleClose = useCallback((id: string) => {
    dispatch({ type: 'CLOSE_FILE', index: Number(id) })
  }, [dispatch])

  const handleContentChange = useCallback((content: string) => {
    dispatch({ type: 'UPDATE_CONTENT', index: state.activeFileIdx, content })
  }, [state.activeFileIdx, dispatch])

  const activeFile = state.openFiles[state.activeFileIdx]

  return (
    <div className="editor-panel-container">
      <TabBar tabs={tabs} activeId={state.activeFileIdx >= 0 ? String(state.activeFileIdx) : null} onSelect={handleSelect} onClose={tabs.length > 1 ? handleClose : undefined} />
      <div className="editor-content">
        {activeFile ? (
          <CodeMirrorInstance
            key={state.activeFileIdx}
            code={activeFile.content}
            onChange={handleContentChange}
            onRun={runCurrentFile}
          />
        ) : (
          <div className="editor-empty">
            <div className="editor-empty-icon">
              <svg width="48" height="48" viewBox="0 0 16 16" fill="#3e3e42"><path d="M9.5 0L12 2.5V14H2V0h7.5zM10 1H3v12h8V3.5L10 1z"/></svg>
            </div>
            <p>No file open</p>
            <p className="editor-empty-hint">Create a new file or open one from Current Folder</p>
          </div>
        )}
      </div>
    </div>
  )
}
