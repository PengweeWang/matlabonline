// Math Engine - wraps mathjs with MATLAB semantics

import {
  create as mathCreate,
  all as mathAll,
  type MathJsInstance,
  type Matrix,
  type Complex,
} from 'mathjs'

const math: MathJsInstance = mathCreate(mathAll, {})

// === Value Types ===

export type MatlabValue =
  | number
  | Complex
  | string
  | boolean
  | MatlabMatrix
  | MatlabCellArray
  | MatlabStruct
  | MatlabFunction
  | null

export interface MatlabMatrix {
  data: Matrix
}

export interface MatlabCellArray {
  cells: MatlabValue[]
}

export interface MatlabStruct {
  fields: Map<string, MatlabValue>
}

export interface MatlabFunction {
  name: string
  params: string[]
  body: any // AST node (Statement[])
  workspace: any // captured scope
}

// === Helpers ===

export function isMatrix(v: MatlabValue): v is MatlabMatrix {
  return v !== null && typeof v === 'object' && 'data' in v && typeof (v as any).data?.size === 'function'
}

export function isNumber(v: MatlabValue): v is number {
  return typeof v === 'number'
}

export function isComplex(v: MatlabValue): v is Complex {
  return v !== null && typeof v === 'object' && 're' in v && 'im' in v
}

export function isString(v: MatlabValue): v is string {
  return typeof v === 'string'
}

export function isLogical(v: MatlabValue): v is boolean {
  return typeof v === 'boolean'
}

export function isCellArray(v: MatlabValue): v is MatlabCellArray {
  return v !== null && typeof v === 'object' && 'cells' in v
}

export function isStruct(v: MatlabValue): v is MatlabStruct {
  return v !== null && typeof v === 'object' && 'fields' in v
}

export function isFunction(v: MatlabValue): v is MatlabFunction {
  return v !== null && typeof v === 'object' && 'params' in v && 'body' in v
}

export function isScalar(v: MatlabValue): boolean {
  if (isNumber(v) || isComplex(v) || isString(v) || isLogical(v)) return true
  if (isMatrix(v)) {
    const size = v.data.size()
    return size.length === 0 || (size.length === 2 && size[0] === 1 && size[1] === 1)
  }
  return false
}

export function toScalar(v: MatlabValue): number {
  if (isNumber(v)) return v
  if (isComplex(v)) return v.re
  if (isLogical(v)) return v ? 1 : 0
  if (isMatrix(v)) {
    const size = v.data.size()
    if (size.length === 0) return v.data.valueOf() as unknown as number
    if (size[0] === 1 && size[1] === 1) return v.data.get([0, 0]) as unknown as number
  }
  throw new Error('Cannot convert to scalar')
}

export function toMatrix(v: MatlabValue): MatlabMatrix {
  if (isMatrix(v)) return v
  if (isNumber(v) || isComplex(v)) {
    return { data: math.matrix([[v]]) }
  }
  if (isLogical(v)) {
    return { data: math.matrix([[v ? 1 : 0]]) }
  }
  throw new Error(`Cannot convert ${typeof v} to matrix`)
}

export function toLogical(v: MatlabValue): boolean {
  if (isLogical(v)) return v
  if (isNumber(v)) return v !== 0
  if (isComplex(v)) return v.re !== 0 || v.im !== 0
  if (isMatrix(v)) {
    const size = v.data.size()
    if (size.length === 2 && size[0] === 1 && size[1] === 1) {
      return (v.data.get([0, 0]) as number) !== 0
    }
  }
  throw new Error('Cannot convert to logical')
}

export function displayValue(v: MatlabValue): string {
  if (v === null) return '[]'
  if (isNumber(v)) {
    if (Number.isInteger(v)) return v.toString()
    // Format like MATLAB
    const s = v.toPrecision(6)
    return parseFloat(s).toString()
  }
  if (isComplex(v)) {
    if (v.im === 0) return displayValue(v.re)
    if (v.re === 0) return `${v.im === 1 ? '' : v.im === -1 ? '-' : v.im}i`
    return `${v.re}${v.im >= 0 ? '+' : ''}${v.im === 1 ? '' : v.im === -1 ? '-' : v.im}i`
  }
  if (isString(v)) return v
  if (isLogical(v)) return v ? '1' : '0'
  if (isMatrix(v)) return displayMatrix(v)
  if (isCellArray(v)) return `{${v.cells.map(displayValue).join(', ')}}`
  if (isStruct(v)) {
    const fields = Array.from(v.fields.entries()).map(([k, val]) => `${k}: ${displayValue(val)}`)
    return `struct(${fields.join(', ')})`
  }
  if (isFunction(v)) return `function ${v.name}`
  return String(v)
}

function displayMatrix(m: MatlabMatrix): string {
  const size = m.data.size()
  if (size.length === 0) return displayValue(m.data.valueOf() as unknown as number)

  const rows = size[0]
  const cols = size[1] || 1

  if (rows === 0 || cols === 0) return '[]'

  // Scalar
  if (rows === 1 && cols === 1) {
    return displayValue(m.data.get([0, 0]) as unknown as number)
  }

  // Row vector
  if (rows === 1) {
    const vals = []
    for (let j = 0; j < cols; j++) {
      vals.push(displayValue(m.data.get([0, j]) as number))
    }
    return vals.join('  ')
  }

  // Column vector or matrix
  const lines = []
  for (let i = 0; i < rows; i++) {
    const vals = []
    for (let j = 0; j < cols; j++) {
      vals.push(displayValue(m.data.get([i, j]) as number))
    }
    lines.push(vals.join('  '))
  }
  return lines.join('\n')
}

// === Matrix Operations ===

export function createMatrix(rows: number, cols: number, _fill: number = 0): MatlabMatrix {
  return { data: math.zeros(rows, cols) as Matrix }
}

export function createMatrixFromData(data: number[][]): MatlabMatrix {
  return { data: math.matrix(data) }
}

export function matrixSize(m: MatlabMatrix): number[] {
  return m.data.size() as number[]
}

export function matrixGet(m: MatlabMatrix, indices: number[]): MatlabValue {
  const val = m.data.get(indices) as number | Complex
  return val
}

export function matrixSet(m: MatlabMatrix, indices: number[], value: number | Complex): void {
  m.data.set(indices, value)
}

// === Arithmetic Operations with MATLAB semantics ===

export function matlabAdd(a: MatlabValue, b: MatlabValue): MatlabValue {
  if (isNumber(a) && isNumber(b)) return a + b
  if (isString(a) && isString(b)) return a + b
  if (isMatrix(a) && isMatrix(b)) {
    return { data: math.add(a.data, b.data) as Matrix }
  }
  if (isScalar(a) && isMatrix(b)) {
    return { data: math.add(a as number, b.data) as Matrix }
  }
  if (isMatrix(a) && isScalar(b)) {
    return { data: math.add(a.data, b as number) as Matrix }
  }
  // Complex cases
  if (isComplex(a) || isComplex(b)) {
    return math.add(a as any, b as any) as Complex
  }
  return math.add(a as any, b as any) as number
}

export function matlabSub(a: MatlabValue, b: MatlabValue): MatlabValue {
  if (isNumber(a) && isNumber(b)) return a - b
  if (isMatrix(a) && isMatrix(b)) {
    return { data: math.subtract(a.data, b.data) as Matrix }
  }
  if (isScalar(a) && isMatrix(b)) {
    return { data: math.subtract(a as number, b.data) as Matrix }
  }
  if (isMatrix(a) && isScalar(b)) {
    return { data: math.subtract(a.data, b as number) as Matrix }
  }
  return math.subtract(a as any, b as any) as number
}

export function matlabMul(a: MatlabValue, b: MatlabValue): MatlabValue {
  if (isNumber(a) && isNumber(b)) return a * b
  if (isMatrix(a) && isMatrix(b)) {
    return { data: math.multiply(a.data, b.data) as Matrix }
  }
  if (isScalar(a) && isMatrix(b)) {
    return { data: math.multiply(a as number, b.data) as Matrix }
  }
  if (isMatrix(a) && isScalar(b)) {
    return { data: math.multiply(a.data, b as number) as Matrix }
  }
  return math.multiply(a as any, b as any) as number
}

export function matlabDiv(a: MatlabValue, b: MatlabValue): MatlabValue {
  if (isNumber(a) && isNumber(b)) return a / b
  if (isMatrix(a) && isMatrix(b)) {
    return { data: math.dotDivide(a.data, b.data) as Matrix }
  }
  if (isScalar(a) && isMatrix(b)) {
    return { data: math.dotDivide(a as number, b.data) as Matrix }
  }
  if (isMatrix(a) && isScalar(b)) {
    return { data: math.dotDivide(a.data, b as number) as Matrix }
  }
  return (a as number) / (b as number)
}

export function matlabPow(a: MatlabValue, b: MatlabValue): MatlabValue {
  if (isNumber(a) && isNumber(b)) return Math.pow(a, b)
  if (isMatrix(a) && isScalar(b)) {
    return { data: math.pow(a.data, b as number) as Matrix }
  }
  return math.pow(a as any, b as any) as number
}

// Element-wise operations
export function matlabDotMul(a: MatlabValue, b: MatlabValue): MatlabValue {
  if (isNumber(a) && isNumber(b)) return a * b
  if (isMatrix(a) && isMatrix(b)) {
    return { data: math.dotMultiply(a.data, b.data) as Matrix }
  }
  if (isScalar(a) && isMatrix(b)) {
    return { data: math.dotMultiply(a as number, b.data) as Matrix }
  }
  if (isMatrix(a) && isScalar(b)) {
    return { data: math.dotMultiply(a.data, b as number) as Matrix }
  }
  return (a as number) * (b as number)
}

export function matlabDotDiv(a: MatlabValue, b: MatlabValue): MatlabValue {
  if (isNumber(a) && isNumber(b)) return a / b
  if (isMatrix(a) && isMatrix(b)) {
    return { data: math.dotDivide(a.data, b.data) as Matrix }
  }
  if (isScalar(a) && isMatrix(b)) {
    return { data: math.dotDivide(a as number, b.data) as Matrix }
  }
  if (isMatrix(a) && isScalar(b)) {
    return { data: math.dotDivide(a.data, b as number) as Matrix }
  }
  return (a as number) / (b as number)
}

export function matlabDotPow(a: MatlabValue, b: MatlabValue): MatlabValue {
  if (isNumber(a) && isNumber(b)) return Math.pow(a, b)
  if (isMatrix(a) && isMatrix(b)) {
    return { data: math.dotPow(a.data, b.data) as Matrix }
  }
  if (isMatrix(a) && isScalar(b)) {
    return { data: math.dotPow(a.data, b as number) as Matrix }
  }
  if (isScalar(a) && isMatrix(b)) {
    return { data: math.dotPow(a as number, b.data) as unknown as Matrix }
  }
  return Math.pow(a as number, b as number)
}

// === Comparison Operations ===

export function matlabEq(a: MatlabValue, b: MatlabValue): boolean | MatlabMatrix {
  if (isNumber(a) && isNumber(b)) return a === b
  if (isString(a) && isString(b)) return a === b
  if (isMatrix(a) && isMatrix(b)) {
    return { data: math.equal(a.data, b.data) as Matrix }
  }
  return a === b
}

export function matlabNeq(a: MatlabValue, b: MatlabValue): boolean | MatlabMatrix {
  if (isNumber(a) && isNumber(b)) return a !== b
  if (isString(a) && isString(b)) return a !== b
  if (isMatrix(a) && isMatrix(b)) {
    return { data: math.unequal(a.data, b.data) as Matrix }
  }
  return a !== b
}

export function matlabLt(a: MatlabValue, b: MatlabValue): boolean {
  return (a as number) < (b as number)
}

export function matlabGt(a: MatlabValue, b: MatlabValue): boolean {
  return (a as number) > (b as number)
}

export function matlabLe(a: MatlabValue, b: MatlabValue): boolean {
  return (a as number) <= (b as number)
}

export function matlabGe(a: MatlabValue, b: MatlabValue): boolean {
  return (a as number) >= (b as number)
}

// === Transpose ===

export function matlabTranspose(a: MatlabValue, conjugate: boolean = true): MatlabValue {
  if (isMatrix(a)) {
    if (conjugate) {
      return { data: math.ctranspose(a.data) as Matrix }
    }
    return { data: math.transpose(a.data) as Matrix }
  }
  if (isComplex(a) && conjugate) {
    return math.complex(a.re, -a.im) as Complex
  }
  return a
}

// === Colon Expression ===

export function matlabColon(start: number, step: number, end: number): MatlabMatrix {
  const values: number[] = []
  if (step > 0) {
    for (let i = start; i <= end; i += step) {
      values.push(i)
    }
  } else if (step < 0) {
    for (let i = start; i >= end; i += step) {
      values.push(i)
    }
  } else {
    // step == 0, just start
    values.push(start)
  }
  return { data: math.matrix([values]) }
}

// === Matrix Indexing (1-based, MATLAB semantics) ===

export function indexMatrix(m: MatlabMatrix, indices: MatlabValue[]): MatlabValue {
  const size = matrixSize(m)
  const rows = size[0] || 1
  const cols = size[1] || 1

  // Convert MATLAB 1-based indices to mathjs 0-based
  const convertIdx = (idx: MatlabValue, dim: number): number | number[] => {
    if (isMatrix(idx)) {
      // Colon expression or index array
      const idxData = idx.data.toArray() as number[] | number[][]
      if (Array.isArray(idxData[0])) {
        return (idxData as number[][])[0].map(i => i - 1)
      }
      return (idxData as number[]).map(i => i - 1)
    }
    if (isNumber(idx)) {
      if (idx === 0) throw new Error('Index must be a positive integer or logical.')
      if (idx < 0) throw new Error('Index must be a positive integer or logical.')
      return idx - 1
    }
    if (isString(idx) && idx === ':') {
      // All indices for this dimension
      return Array.from({ length: dim }, (_, i) => i)
    }
    throw new Error(`Invalid index type: ${typeof idx}`)
  }

  if (indices.length === 1) {
    // Linear indexing: A(k) - MATLAB uses column-major order
    const idx = convertIdx(indices[0], rows * cols)
    if (Array.isArray(idx)) {
      // Multiple indices
      const values = idx.map(i => {
        const row = i % rows
        const col = Math.floor(i / rows)
        return m.data.get([row, col]) as number
      })
      return { data: math.matrix([values]) }
    }
    const row = idx % rows
    const col = Math.floor(idx / rows)
    return m.data.get([row, col]) as number
  }

  // A(row, col) indexing
  const rowIdx = convertIdx(indices[0], rows)
  const colIdx = convertIdx(indices[1], cols)

  if (!Array.isArray(rowIdx) && !Array.isArray(colIdx)) {
    // Single element
    return m.data.get([rowIdx, colIdx]) as number
  }

  // Submatrix
  const rowIndices = Array.isArray(rowIdx) ? rowIdx : [rowIdx]
  const colIndices = Array.isArray(colIdx) ? colIdx : [colIdx]

  const result: number[][] = []
  for (const r of rowIndices) {
    const row: number[] = []
    for (const c of colIndices) {
      row.push(m.data.get([r, c]) as number)
    }
    result.push(row)
  }

  return { data: math.matrix(result) }
}

// === Cell Array Indexing ===

export function indexCellArray(c: MatlabCellArray, indices: number[]): MatlabValue {
  if (indices.length === 1) {
    return c.cells[indices[0] - 1] ?? null
  }
  throw new Error('Cell array indexing supports single index only')
}

// === Struct Access ===

export function accessStruct(s: MatlabStruct, field: string): MatlabValue {
  return s.fields.get(field) ?? null
}

export function setStructField(s: MatlabStruct, field: string, value: MatlabValue): void {
  s.fields.set(field, value)
}

// === Math Functions ===

// Helper: apply a scalar function element-wise to a matrix
function elemwise(m: MatlabMatrix, fn: (v: number) => number): MatlabMatrix {
  return { data: m.data.map(fn) as Matrix }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const mathFunctions: Record<string, any> = {
  // Trigonometric
  sin: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.sin)
    return Math.sin(x as number)
  },
  cos: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.cos)
    return Math.cos(x as number)
  },
  tan: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.tan)
    return Math.tan(x as number)
  },
  asin: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.asin)
    return Math.asin(x as number)
  },
  acos: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.acos)
    return Math.acos(x as number)
  },
  atan: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.atan)
    return Math.atan(x as number)
  },
  atan2: (y: MatlabValue, x: MatlabValue) => Math.atan2(y as number, x as number),

  // Exponential & Log
  exp: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.exp)
    return Math.exp(x as number)
  },
  log: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.log)
    return Math.log(x as number)
  },
  log10: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.log10)
    return Math.log10(x as number)
  },
  log2: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.log2)
    return Math.log2(x as number)
  },
  sqrt: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.sqrt)
    return Math.sqrt(x as number)
  },

  // Rounding
  abs: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.abs)
    if (isComplex(x)) return math.abs(x) as number
    return Math.abs(x as number)
  },
  sign: (x: MatlabValue) => {
    if (isNumber(x)) return Math.sign(x)
    if (isMatrix(x)) return elemwise(x, Math.sign)
    return Math.sign(x as unknown as number)
  },
  floor: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.floor)
    return Math.floor(x as number)
  },
  ceil: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.ceil)
    return Math.ceil(x as number)
  },
  round: (x: MatlabValue) => {
    if (isMatrix(x)) return elemwise(x, Math.round)
    return Math.round(x as number)
  },
  fix: (x: MatlabValue) => {
    if (isNumber(x)) return x >= 0 ? Math.floor(x) : Math.ceil(x)
    if (isMatrix(x)) return elemwise(x, v => v >= 0 ? Math.floor(v) : Math.ceil(v))
    return x as unknown as number
  },

  // Modulo
  mod: (a: MatlabValue, b: MatlabValue) => {
    if (isNumber(a) && isNumber(b)) return ((a % b) + b) % b
    return a as number
  },
  rem: (a: MatlabValue, b: MatlabValue) => {
    if (isNumber(a) && isNumber(b)) return a % b
    return a as number
  },

  // Matrix creation
  zeros: (...args: MatlabValue[]) => {
    const dims = args.map(a => toScalar(a))
    if (dims.length === 1) return { data: math.zeros(dims[0], dims[0]) as Matrix }
    return { data: math.zeros(...dims) as Matrix }
  },
  ones: (...args: MatlabValue[]) => {
    const dims = args.map(a => toScalar(a))
    if (dims.length === 1) return { data: math.ones(dims[0], dims[0]) as Matrix }
    return { data: math.ones(...dims) as Matrix }
  },
  eye: (...args: MatlabValue[]) => {
    const dims = args.map(a => toScalar(a))
    if (dims.length === 1) return { data: math.identity(dims[0]) as Matrix }
    return { data: math.identity(dims[0], dims[1]) as Matrix }
  },
  linspace: (a: MatlabValue, b: MatlabValue, n?: MatlabValue) => {
    const count = n !== undefined && n !== null ? toScalar(n) : 100
    const start = toScalar(a)
    const end = toScalar(b)
    const values = Array.from({ length: count }, (_, i) => start + (end - start) * i / (count - 1))
    return { data: math.matrix([values]) }
  },

  // Matrix info
  size: (x: MatlabValue) => {
    if (isMatrix(x)) {
      const s = matrixSize(x)
      return { data: math.matrix([s]) }
    }
    return { data: math.matrix([[1, 1]]) }
  },
  length: (x: MatlabValue) => {
    if (isMatrix(x)) {
      const s = matrixSize(x)
      return Math.max(...s)
    }
    if (isString(x)) return x.length
    return 1
  },
  numel: (x: MatlabValue) => {
    if (isMatrix(x)) {
      const s = matrixSize(x)
      return s.reduce((a, b) => a * b, 1)
    }
    return 1
  },
  end: (_x: MatlabValue) => {
    // 'end' is context-dependent, handled by evaluator
    return 0
  },

  // Matrix operations
  reshape: (x: MatlabValue, ...dims: MatlabValue[]) => {
    const m = toMatrix(x)
    const newDims = dims.map(d => toScalar(d))
    return { data: math.reshape(m.data, newDims) as Matrix }
  },
  transpose: (x: MatlabValue) => matlabTranspose(x, false),
  ctranspose: (x: MatlabValue) => matlabTranspose(x, true),
  diag: (x: MatlabValue, k?: MatlabValue) => {
    const m = toMatrix(x)
    const offset = k ? toScalar(k) : 0
    return { data: math.diag(m.data, offset) as Matrix }
  },
  triu: (x: MatlabValue) => {
    const m = toMatrix(x)
    return { data: (math as any).triu(m.data) as Matrix }
  },
  tril: (x: MatlabValue) => {
    const m = toMatrix(x)
    return { data: (math as any).tril(m.data) as Matrix }
  },

  // Aggregation
  sum: (x: MatlabValue, dim?: MatlabValue) => {
    if (isMatrix(x)) {
      if (dim) {
        const d = toScalar(dim) - 1 // MATLAB 1-based to 0-based
        return { data: (math.sum as any)(x.data, d) as Matrix }
      }
      return math.sum(x.data) as number
    }
    return x as unknown as number
  },
  prod: (x: MatlabValue, dim?: MatlabValue) => {
    if (isMatrix(x)) {
      if (dim) {
        const d = toScalar(dim) - 1
        return { data: (math.prod as any)(x.data, d) as Matrix }
      }
      return math.prod(x.data) as number
    }
    return x as unknown as number
  },
  max: (...args: MatlabValue[]) => {
    if (args.length === 1 && isMatrix(args[0])) {
      return math.max(args[0].data) as number
    }
    if (args.length === 2) {
      if (isNumber(args[0]) && isNumber(args[1])) return Math.max(args[0], args[1])
    }
    return Math.max(...args.map(a => toScalar(a)))
  },
  min: (...args: MatlabValue[]) => {
    if (args.length === 1 && isMatrix(args[0])) {
      return math.min(args[0].data) as number
    }
    if (args.length === 2) {
      if (isNumber(args[0]) && isNumber(args[1])) return Math.min(args[0], args[1])
    }
    return Math.min(...args.map(a => toScalar(a)))
  },
  sort: (x: MatlabValue) => {
    if (isMatrix(x)) {
      const arr = (x.data.toArray() as number[][])[0] || []
      return { data: math.matrix([arr.slice().sort((a, b) => a - b)]) }
    }
    return x
  },
  find: (x: MatlabValue) => {
    if (isMatrix(x)) {
      const size = matrixSize(x)
      const indices: number[] = []
      for (let j = 0; j < (size[1] || 1); j++) {
        for (let i = 0; i < (size[0] || 1); i++) {
          if ((x.data.get([i, j]) as number) !== 0) {
            indices.push(i * (size[1] || 1) + j + 1) // 1-based linear index
          }
        }
      }
      return { data: math.matrix([indices]) }
    }
    return x
  },

  // Linear algebra
  inv: (x: MatlabValue) => {
    const m = toMatrix(x)
    return { data: math.inv(m.data) as Matrix }
  },
  det: (x: MatlabValue) => {
    const m = toMatrix(x)
    return math.det(m.data) as number
  },
  norm: (x: MatlabValue, p?: MatlabValue) => {
    const m = toMatrix(x)
    const ord = p ? toScalar(p) : 2
    return math.norm(m.data, ord) as number
  },
  eig: (x: MatlabValue) => {
    const m = toMatrix(x)
    const result = math.eigs(m.data)
    const vals = result.values as unknown as number[]
    return {
      data: math.matrix([Array.from(vals)])
    }
  },

  // Display
  disp: (x: MatlabValue) => {
    return x // The evaluator handles output
  },

  // String functions
  sprintf: (...args: MatlabValue[]) => {
    const fmt = args[0] as string
    let result = fmt
    let argIdx = 1
    result = result.replace(/%[dfsegiuoxXeEgG]/g, () => {
      return argIdx < args.length ? String(args[argIdx++]) : ''
    })
    return result
  },
  fprintf: (...args: MatlabValue[]) => {
    return mathFunctions.sprintf(...args)
  },
  num2str: (x: MatlabValue) => displayValue(x),
  str2num: (x: MatlabValue) => parseFloat(x as string),
  strcat: (...args: MatlabValue[]) => args.map(String).join(''),
  strcmp: (a: MatlabValue, b: MatlabValue) => (a as string) === (b as string),
  strrep: (str: MatlabValue, old: MatlabValue, rep: MatlabValue) =>
    (str as string).split(old as string).join(rep as string),

  // Type checking
  isnumeric: (x: MatlabValue) => isNumber(x) || isComplex(x) || (isMatrix(x) && !isLogical(x)),
  ischar: (x: MatlabValue) => isString(x),
  isstring: (x: MatlabValue) => isString(x),
  iscell: (x: MatlabValue) => isCellArray(x),
  isstruct: (x: MatlabValue) => isStruct(x),
  islogical: (x: MatlabValue) => isLogical(x),
  ismatrix: (x: MatlabValue) => isMatrix(x),
  isscalar: (x: MatlabValue) => isScalar(x),
  isvector: (x: MatlabValue) => {
    if (!isMatrix(x)) return isScalar(x)
    const s = matrixSize(x)
    return s.length === 2 && (s[0] === 1 || s[1] === 1)
  },
  isempty: (x: MatlabValue) => {
    if (x === null) return true
    if (isMatrix(x)) {
      const s = matrixSize(x)
      return s.some(d => d === 0)
    }
    if (isString(x)) return x.length === 0
    if (isCellArray(x)) return x.cells.length === 0
    return false
  },

  // Cell & Struct
  cell: (...args: MatlabValue[]) => {
    const dims = args.map(a => toScalar(a))
    const cells: MatlabValue[] = new Array(dims.reduce((a, b) => a * b, 1)).fill(null)
    return { cells }
  },
  struct: (...args: MatlabValue[]) => {
    const fields = new Map<string, MatlabValue>()
    for (let i = 0; i < args.length; i += 2) {
      const name = args[i] as string
      const value = args[i + 1] ?? null
      fields.set(name, value)
    }
    return { fields }
  },
  fieldnames: (x: MatlabValue) => {
    if (isStruct(x)) {
      return Array.from(x.fields.keys())
    }
    return []
  },
  isfield: (x: MatlabValue, name: MatlabValue) => {
    if (isStruct(x)) return x.fields.has(name as string)
    return false
  },

  // Constants
  pi: Math.PI,
  inf: Infinity,
  NaN: NaN,
  eps: Number.EPSILON,
  i: math.complex(0, 1) as Complex,
  j: math.complex(0, 1) as Complex,
}
