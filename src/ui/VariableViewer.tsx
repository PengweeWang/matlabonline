import type { IDockviewPanelProps } from 'dockview-core'
import type { MatlabValue } from '../engine/mathEngine'
import { isMatrix, isNumber, isComplex, isString, isLogical, isCellArray, isStruct, isFunction } from '../engine/mathEngine'

function formatCell(v: MatlabValue): string {
  if (v === null) return '[]'
  if (isNumber(v)) {
    if (Number.isInteger(v)) return v.toString()
    return parseFloat(v.toPrecision(6)).toString()
  }
  if (isComplex(v)) return `${v.re.toFixed(4)}+${v.im.toFixed(4)}i`
  if (isString(v)) return v as string
  if (isLogical(v)) return v ? '1' : '0'
  if (isMatrix(v)) {
    const size = (v as any).data.size()
    if (size[0] === 1 && size[1] === 1) return formatCell((v as any).data.get([0, 0]))
    return `[${size.join('x')} double]`
  }
  if (isCellArray(v)) return `{${(v as any).cells.length} cell}`
  if (isStruct(v)) return `struct`
  if (isFunction(v)) return `@${(v as any).name}`
  return String(v)
}

function MatrixView({ value }: { value: MatlabValue }) {
  if (!isMatrix(value)) return null
  const m = value as any
  const size = m.data.size() as number[]
  const rows = size[0] || 1
  const cols = size[1] || 1

  return (
    <div className="vv-matrix-wrapper">
      <table className="vv-matrix-table">
        <thead>
          <tr>
            <th className="vv-matrix-corner"></th>
            {Array.from({ length: cols }, (_, j) => (
              <th key={j} className="vv-matrix-col-header">{j + 1}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, i) => (
            <tr key={i}>
              <td className="vv-matrix-row-header">{i + 1}</td>
              {Array.from({ length: cols }, (_, j) => {
                const val = m.data.get([i, j]) as number
                return (
                  <td key={j} className="vv-matrix-cell">
                    {isNumber(val)
                      ? (Number.isInteger(val) ? val.toString() : parseFloat(val.toPrecision(6)).toString())
                      : formatCell(val)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CellArrayView({ value }: { value: MatlabValue }) {
  if (!isCellArray(value)) return null
  const cells = (value as any).cells as MatlabValue[]

  return (
    <div className="vv-cell-array">
      {cells.map((cell, i) => (
        <div key={i} className="vv-cell-item">
          <span className="vv-cell-index">{`{${i + 1}}`}</span>
          <span className="vv-cell-value">{formatCell(cell)}</span>
        </div>
      ))}
    </div>
  )
}

function StructView({ value }: { value: MatlabValue }) {
  if (!isStruct(value)) return null
  const fields = (value as any).fields as Map<string, MatlabValue>

  return (
    <div className="vv-struct">
      {Array.from(fields.entries()).map(([name, val]) => (
        <div key={name} className="vv-struct-field">
          <span className="vv-struct-name">.{name}</span>
          <span className="vv-struct-value">{formatCell(val)}</span>
        </div>
      ))}
    </div>
  )
}

function VariableBody({ name, value }: { name: string; value: MatlabValue }) {
  const getTypeName = () => {
    if (value === null) return 'null'
    if (isNumber(value)) return 'double'
    if (isComplex(value)) return 'complex'
    if (isString(value)) return 'char'
    if (isLogical(value)) return 'logical'
    if (isMatrix(value)) return 'double'
    if (isCellArray(value)) return 'cell'
    if (isStruct(value)) return 'struct'
    if (isFunction(value)) return 'function'
    return typeof value
  }

  const getSizeStr = () => {
    if (isMatrix(value)) {
      const size = (value as any).data.size()
      return size.join('x')
    }
    if (isString(value)) return `1x${(value as string).length}`
    return '1x1'
  }

  return (
    <div className="vv-container">
      <div className="vv-info-bar">
        <span className="vv-type">{getTypeName()}</span>
        <span className="vv-size">{getSizeStr()}</span>
      </div>
      <div className="vv-body">
        {isMatrix(value) ? (
          <MatrixView value={value} />
        ) : isCellArray(value) ? (
          <CellArrayView value={value} />
        ) : isStruct(value) ? (
          <StructView value={value} />
        ) : (
          <div className="vv-scalar">
            <pre className="vv-scalar-value">{formatCell(value)}</pre>
          </div>
        )}
      </div>
    </div>
  )
}

// Dockview panel component
export default function VariableViewer(props: IDockviewPanelProps<{ varName: string; varValue: MatlabValue }>) {
  const { varName, varValue } = props.params
  return <VariableBody name={varName} value={varValue} />
}
