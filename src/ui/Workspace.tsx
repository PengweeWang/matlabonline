import { useAppContext } from '../store/AppContext'
import type { MatlabValue } from '../engine/mathEngine'
import { isMatrix, isNumber, isComplex, isString, isLogical, isCellArray, isStruct, isFunction } from '../engine/mathEngine'

function getTypeName(v: MatlabValue): string {
  if (v === null) return 'null'
  if (isNumber(v)) return 'double'
  if (isComplex(v)) return 'complex'
  if (isString(v)) return 'char'
  if (isLogical(v)) return 'logical'
  if (isMatrix(v)) return 'double'
  if (isCellArray(v)) return 'cell'
  if (isStruct(v)) return 'struct'
  if (isFunction(v)) return 'function'
  return typeof v
}

function getSizeStr(v: MatlabValue): string {
  if (isMatrix(v)) {
    const size = v.data.size()
    return size.join('x')
  }
  if (isString(v)) return `1x${v.length}`
  return '1x1'
}

function getValueStr(v: MatlabValue): string {
  if (v === null) return '[]'
  if (isNumber(v)) {
    if (Number.isInteger(v)) return v.toString()
    return parseFloat(v.toPrecision(6)).toString()
  }
  if (isComplex(v)) {
    return `${v.re.toFixed(2)}+${v.im.toFixed(2)}i`
  }
  if (isString(v)) return `'${v}'`
  if (isLogical(v)) return v ? 'true' : 'false'
  if (isMatrix(v)) {
    const size = v.data.size()
    if (size[0] === 1 && size[1] === 1) {
      return getValueStr(v.data.get([0, 0]) as number)
    }
    return `[${size.join('x')} double]`
  }
  if (isCellArray(v)) return `{${v.cells.length} cell}`
  if (isStruct(v)) return `struct(${v.fields.size} fields)`
  if (isFunction(v)) return `@${v.name}`
  return String(v)
}

export default function Workspace() {
  const { state, openVariableViewer } = useAppContext()

  const entries = Array.from(state.variables.entries())
    .filter(([name]) => !name.startsWith('_'))
    .sort((a, b) => a[0].localeCompare(b[0]))

  return (
    <div className="workspace-panel">
      <div className="workspace-table-header">
        <span className="wh-col-name">Name</span>
        <span className="wh-col-value">Value</span>
        <span className="wh-col-type">Type</span>
        <span className="wh-col-size">Size</span>
      </div>
      <div className="workspace-table-body">
        {entries.length === 0 && (
          <div className="workspace-empty">No variables</div>
        )}
        {entries.map(([name, value]) => (
          <div
            key={name}
            className="workspace-row"
            onDoubleClick={() => openVariableViewer(name, value)}
          >
            <span className="wh-col-name" title={name}>{name}</span>
            <span className="wh-col-value" title={getValueStr(value)}>{getValueStr(value)}</span>
            <span className="wh-col-type">{getTypeName(value)}</span>
            <span className="wh-col-size">{getSizeStr(value)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
