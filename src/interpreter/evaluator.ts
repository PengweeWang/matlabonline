// MATLAB Evaluator - Tree-walking interpreter

import type {
  Program, Statement, Expression,
  NumberLiteral, StringLiteral, MatrixLiteral, CellArrayLiteral, LogicalLiteral,
  Identifier, FieldAccess, IndexExpr, CellIndexExpr,
  BinaryExpr, UnaryExpr, ColonExpr, TransposeExpr, FunctionCall, AnonymousFunc,
  Assignment, MultiAssignment, ExprStatement,
  IfStmt, ForStmt, WhileStmt, SwitchStmt, TryCatchStmt,
  FunctionDef, ReturnStmt, BreakStmt, ContinueStmt,
} from './ast'

import {
  type MatlabValue, type MatlabMatrix, type MatlabCellArray, type MatlabStruct, type MatlabFunction,
  isMatrix, isNumber, isComplex, isString, isLogical, isCellArray, isStruct, isFunction, isScalar,
  toScalar, toMatrix, toLogical, displayValue,
  matlabAdd, matlabSub, matlabMul, matlabDiv, matlabPow,
  matlabDotMul, matlabDotDiv, matlabDotPow,
  matlabEq, matlabNeq, matlabLt, matlabGt, matlabLe, matlabGe,
  matlabTranspose, matlabColon, indexMatrix, indexCellArray, accessStruct,
  mathFunctions, createMatrixFromData,
} from '../engine/mathEngine'

import { Workspace } from './workspace'
import { tokenize } from './lexer'
import { parse } from './parser'
import type { PlotManager } from '../engine/PlotManager'
import { complex } from 'mathjs'

// === Exceptions for control flow ===

class ReturnException extends Error {
  value: MatlabValue
  constructor(value: MatlabValue) {
    super()
    this.value = value
  }
}

class BreakException extends Error {
  constructor() { super() }
}

class ContinueException extends Error {
  constructor() { super() }
}

function processEscapes(s: string): string {
  return s.replace(/\\([nrtbfv0\\'"])/g, (_, ch: string) => {
    switch (ch) {
      case 'n': return '\n'
      case 'r': return '\r'
      case 't': return '\t'
      case 'b': return '\b'
      case 'f': return '\f'
      case 'v': return '\v'
      case '0': return '\0'
      case '\\': return '\\'
      case "'": return "'"
      case '"': return '"'
      default: return '\\' + ch
    }
  })
}

// === Output callback type ===

export type OutputCallback = (text: string) => void

// === Evaluator ===

export type FileResolver = (name: string) => string | null

export class Evaluator {
  private globalWorkspace: Workspace
  private outputCallback: OutputCallback
  private builtinNames: Set<string>
  private fileResolver: FileResolver | null
  private insideFunctionDepth: number = 0
  private plotManager: PlotManager | null = null
  private searchPath: string[] = []

  constructor(outputCallback: OutputCallback = console.log, fileResolver: FileResolver | null = null, plotManager: PlotManager | null = null) {
    this.globalWorkspace = new Workspace()
    this.outputCallback = outputCallback
    this.builtinNames = new Set()
    this.fileResolver = fileResolver
    this.plotManager = plotManager

    // Register built-in functions
    this.registerBuiltins()

    // Register plot functions if PlotManager is available
    if (plotManager) {
      this.registerPlotFunctions(plotManager)
    }
  }

  setFileResolver(resolver: FileResolver): void {
    this.fileResolver = resolver
  }

  setOutputCallback(callback: OutputCallback): void {
    this.outputCallback = callback
  }

  private registerBuiltins(): void {
    for (const [name, fn] of Object.entries(mathFunctions)) {
      this.globalWorkspace.setLocal(name, fn as MatlabValue)
      this.builtinNames.add(name)
    }

    // Override fprintf to use outputCallback
    this.globalWorkspace.setLocal('fprintf', ((...args: MatlabValue[]) => {
      const result = mathFunctions.sprintf(...args)
      this.outputCallback(result as string)
      return result
    }) as any)
    this.builtinNames.add('fprintf')

    // Override disp to use outputCallback
    this.globalWorkspace.setLocal('disp', ((x: MatlabValue) => {
      const text = displayValue(x)
      this.outputCallback(text)
      return null
    }) as any)
    this.builtinNames.add('disp')

    // Register 'run' built-in
    this.globalWorkspace.setLocal('run', ((filename: string) => {
      this.runFile(filename)
      return null
    }) as any)
    this.builtinNames.add('run')

    // Register path management built-ins
    this.globalWorkspace.setLocal('path', ((...args: MatlabValue[]) => {
      if (args.length === 0) {
        return this.searchPath.length > 0 ? this.searchPath.join(':') : ''
      }
      return null
    }) as any)
    this.builtinNames.add('path')

    this.globalWorkspace.setLocal('addpath', ((...args: MatlabValue[]) => {
      for (const arg of args) {
        const dir = String(arg)
        if (!this.searchPath.includes(dir)) {
          this.searchPath.unshift(dir)
        }
      }
      return null
    }) as any)
    this.builtinNames.add('addpath')

    this.globalWorkspace.setLocal('rmpath', ((...args: MatlabValue[]) => {
      for (const arg of args) {
        const dir = String(arg)
        this.searchPath = this.searchPath.filter(p => p !== dir)
      }
      return null
    }) as any)
    this.builtinNames.add('rmpath')
  }

  private registerPlotFunctions(pm: PlotManager): void {
    const fns: Record<string, (...args: MatlabValue[]) => MatlabValue> = {
      figure: (n?) => { pm.figure(n !== undefined && n !== null ? toScalar(n) : undefined); return null },
      clf: () => { pm.clf(); return null },
      plot: (...args) => { pm.plot(args); return null },
      scatter: (...args) => { pm.scatter(args); return null },
      bar: (...args) => { pm.bar(args); return null },
      histogram: (x, nbins?) => { pm.histogram(x, nbins ?? undefined); return null },
      stem: (...args) => { pm.stem(args); return null },
      area: (...args) => { pm.area(args); return null },
      surf: (...args) => { pm.surf(args); return null },
      contour: (...args) => { pm.contour(args); return null },
      mesh: (...args) => { pm.mesh(args); return null },
      xlabel: (s) => { pm.xlabel(String(s)); return null },
      ylabel: (s) => { pm.ylabel(String(s)); return null },
      title: (s) => { pm.title(String(s)); return null },
      legend: (...args) => { pm.legend(...args.map(String)); return null },
      xlim: (...args) => { pm.xlim(toScalar(args[0]), toScalar(args[1])); return null },
      ylim: (...args) => { pm.ylim(toScalar(args[0]), toScalar(args[1])); return null },
      grid: (on) => {
        const val = typeof on === 'string' ? on.toLowerCase() !== 'off' : !!on
        pm.grid(val)
        return null
      },
      hold: (on?) => {
        if (on === undefined) { pm.hold(true); return null }
        const val = typeof on === 'string' ? on.toLowerCase() !== 'off' : !!on
        pm.hold(val)
        return null
      },
      subplot: (m, n, p) => { pm.subplot(toScalar(m), toScalar(n), toScalar(p)); return null },
      meshgrid: (x, y?) => {
        const xArr = isMatrix(x) ? ((x as MatlabMatrix).data.toArray() as number[][])[0] || [] : [x as number]
        const yArr = y !== undefined ? (isMatrix(y) ? ((y as MatlabMatrix).data.toArray() as number[][])[0] || [] : [y as number]) : xArr
        const X: number[][] = []
        const Y: number[][] = []
        for (let i = 0; i < yArr.length; i++) {
          X.push(xArr)
          Y.push(Array(xArr.length).fill(yArr[i]))
        }
        // Return X as matrix (meshgrid returns two outputs in MATLAB, but we return X for now)
        return createMatrixFromData(X)
      },
    }

    for (const [name, fn] of Object.entries(fns)) {
      this.globalWorkspace.setLocal(name, fn as MatlabValue)
      this.builtinNames.add(name)
    }
  }

  execute(program: Program): MatlabValue {
    let lastValue: MatlabValue = null
    for (const stmt of program.body) {
      lastValue = this.execStatement(stmt, this.globalWorkspace)
    }
    return lastValue
  }

  runFile(filename: string): MatlabValue {
    if (!this.fileResolver) {
      throw new Error('File resolver not set')
    }

    // Resolve filename: add .m if missing
    let name = filename.trim()
    if (!name.endsWith('.m')) {
      name = name + '.m'
    }

    // Try absolute path first, then search current directory and /scripts
    let content: string | null = null
    if (name.startsWith('/')) {
      content = this.fileResolver(name)
    } else {
      // Try current path
      content = this.fileResolver('/' + name)
      if (content === null) {
        content = this.fileResolver('/scripts/' + name)
      }
    }

    if (content === null) {
      throw new Error(`File not found: ${filename}`)
    }

    const tokens = tokenize(content)
    const program = parse(tokens)
    return this.execute(program)
  }

  getWorkspace(): Workspace {
    return this.globalWorkspace
  }

  getVariables(): Map<string, MatlabValue> {
    const all = this.globalWorkspace.getLocalVars()
    const userVars = new Map<string, MatlabValue>()
    for (const [name, value] of all) {
      if (!this.builtinNames.has(name)) {
        userVars.set(name, value)
      }
    }
    return userVars
  }

  clearUserVariables(): void {
    for (const [name] of this.globalWorkspace.getLocalVars()) {
      if (!this.builtinNames.has(name)) {
        this.globalWorkspace.delete(name)
      }
    }
  }

  // === Statement Execution ===

  private execStatement(stmt: Statement, ws: Workspace): MatlabValue {
    switch (stmt.type) {
      case 'Assignment': return this.execAssignment(stmt as Assignment, ws)
      case 'MultiAssignment': return this.execMultiAssignment(stmt as MultiAssignment, ws)
      case 'ExprStatement': return this.execExprStatement(stmt as ExprStatement, ws)
      case 'IfStmt': return this.execIf(stmt as IfStmt, ws)
      case 'ForStmt': return this.execFor(stmt as ForStmt, ws)
      case 'WhileStmt': return this.execWhile(stmt as WhileStmt, ws)
      case 'SwitchStmt': return this.execSwitch(stmt as SwitchStmt, ws)
      case 'TryCatchStmt': return this.execTryCatch(stmt as TryCatchStmt, ws)
      case 'FunctionDef': return this.execFunctionDef(stmt as FunctionDef, ws)
      case 'ReturnStmt': throw new ReturnException(undefined)
      case 'BreakStmt': throw new BreakException()
      case 'ContinueStmt': throw new ContinueException()
      default:
        throw new Error(`Unknown statement type: ${(stmt as any).type}`)
    }
  }

  private execAssignment(stmt: Assignment, ws: Workspace): MatlabValue {
    const value = this.evalExpr(stmt.value, ws)

    if (stmt.target.type === 'Identifier') {
      ws.set(stmt.target.name, value)
    } else if (stmt.target.type === 'IndexExpr') {
      // Indexed assignment: A(i) = value or A(i,j) = value
      const target = stmt.target as IndexExpr
      const obj = this.evalExpr(target.object, ws)
      const indices = target.args.map(a => this.evalExpr(a, ws))

      if (isMatrix(obj)) {
        // Matrix indexed assignment
        this.matrixIndexedSet(obj, indices, value)
      } else if (isCellArray(obj)) {
        const idx = indices.map(i => toScalar(i))
        obj.cells[idx[0] - 1] = value
      } else if (isStruct(obj) && target.args.length === 1) {
        // s.field = value (shouldn't happen here, but handle anyway)
        throw new Error('Struct field assignment not supported via index')
      }
    } else if (stmt.target.type === 'FieldAccess') {
      // s.field = value
      const fa = stmt.target as FieldAccess
      const obj = this.evalExpr(fa.object, ws)
      if (isStruct(obj)) {
        obj.fields.set(fa.field, value)
      } else {
        throw new Error('Cannot assign to field of non-struct')
      }
    }

    if (!stmt.suppressOutput && this.insideFunctionDepth === 0) {
      const varName = stmt.target.type === 'Identifier' ? (stmt.target as Identifier).name : null
      const disp = displayValue(value)
      if (varName) {
        this.outputCallback(`${varName} =\n${disp.split('\n').map(l => '  ' + l).join('\n')}`)
      } else {
        this.outputCallback(disp)
      }
    }

    return value
  }

  private matrixIndexedSet(m: MatlabMatrix, indices: MatlabValue[], value: MatlabValue): void {
    const size = m.data.size() as number[]
    const rows = size[0] || 1
    const cols = size[1] || 1

    const to0Based = (idx: MatlabValue, dim: number): number | number[] => {
      if (isNumber(idx)) return idx - 1
      if (isMatrix(idx)) {
        const arr = (idx.data.toArray() as number[][])[0] || (idx.data.toArray() as number[])
        return (arr as number[]).map(i => i - 1)
      }
      if (isString(idx) && idx === ':') {
        return Array.from({ length: dim }, (_, i) => i)
      }
      throw new Error(`Invalid index: ${idx}`)
    }

    if (indices.length === 1) {
      const idx = to0Based(indices[0], rows * cols)
      const numVal = isNumber(value) ? value : toScalar(value)
      if (Array.isArray(idx)) {
        for (const i of idx) {
          const row = i % rows
          const col = Math.floor(i / rows)
          m.data.set([row, col], numVal)
        }
      } else {
        const row = idx % rows
        const col = Math.floor(idx / rows)
        m.data.set([row, col], numVal)
      }
    } else {
      const rowIdx = to0Based(indices[0], rows)
      const colIdx = to0Based(indices[1], cols)
      const numVal = isNumber(value) ? value : toScalar(value)

      const rArr = Array.isArray(rowIdx) ? rowIdx : [rowIdx]
      const cArr = Array.isArray(colIdx) ? colIdx : [colIdx]

      if (isMatrix(value) && rArr.length > 1 && cArr.length > 1) {
        // Assign submatrix
        for (let ri = 0; ri < rArr.length; ri++) {
          for (let ci = 0; ci < cArr.length; ci++) {
            m.data.set([rArr[ri], cArr[ci]], (value as MatlabMatrix).data.get([ri, ci]) as number)
          }
        }
      } else {
        for (const r of rArr) {
          for (const c of cArr) {
            m.data.set([r, c], numVal)
          }
        }
      }
    }
  }

  private execMultiAssignment(stmt: MultiAssignment, ws: Workspace): MatlabValue {
    const value = this.evalExpr(stmt.value, ws)

    if (isFunction(value)) {
      // Call user function and distribute outputs
      const results = this.callUserFunction(value, [])
      if (Array.isArray(results)) {
        for (let i = 0; i < stmt.targets.length; i++) {
          const target = stmt.targets[i]
          if (target.type === 'Identifier') {
            ws.set(target.name, results[i] ?? null)
          }
        }
      } else {
        if (stmt.targets.length > 0 && stmt.targets[0].type === 'Identifier') {
          ws.set((stmt.targets[0] as Identifier).name, results)
        }
      }
    } else if (isMatrix(value)) {
      // Destructure matrix result
      // MATLAB behavior: if function returns a row vector, [a,b] = f() assigns elements
      const m = value as MatlabMatrix
      const size = m.data.size() as number[]
      for (let i = 0; i < stmt.targets.length; i++) {
        const target = stmt.targets[i]
        if (target.type === 'Identifier') {
          let val: MatlabValue = null
          if (size.length === 2) {
            if (size[0] === 1) {
              // Row vector: get element i
              val = i < size[1] ? m.data.get([0, i]) as number : null
            } else if (size[1] === 1) {
              // Column vector: get element i
              val = i < size[0] ? m.data.get([i, 0]) as number : null
            }
          }
          ws.set(target.name, val)
        }
      }
    } else {
      // Single value: first target gets it
      if (stmt.targets.length > 0 && stmt.targets[0].type === 'Identifier') {
        ws.set((stmt.targets[0] as Identifier).name, value)
      }
    }

    return value
  }

  private isOutputSuppressedCall(expr: Expression): boolean {
    if (expr.type !== 'IndexExpr') return false
    const obj = (expr as IndexExpr).object
    return obj.type === 'Identifier' &&
      ((obj as Identifier).name === 'fprintf' || (obj as Identifier).name === 'disp')
  }

  private execExprStatement(stmt: ExprStatement, ws: Workspace): MatlabValue {
    const value = this.evalExpr(stmt.expression, ws)

    if (!stmt.suppressOutput && this.insideFunctionDepth === 0 && value !== null && value !== undefined) {
      ws.set('ans', value)
      if (!this.isOutputSuppressedCall(stmt.expression)) {
        const disp = displayValue(value)
        this.outputCallback(`ans =\n${disp.split('\n').map(l => '  ' + l).join('\n')}`)
      }
    }

    return value
  }

  private execIf(stmt: IfStmt, ws: Workspace): MatlabValue {
    if (toLogical(this.evalExpr(stmt.condition, ws))) {
      return this.execBlock(stmt.thenBody, ws)
    }

    for (const elseif of stmt.elseifClauses) {
      if (toLogical(this.evalExpr(elseif.condition, ws))) {
        return this.execBlock(elseif.body, ws)
      }
    }

    if (stmt.elseBody) {
      return this.execBlock(stmt.elseBody, ws)
    }

    return null
  }

  private execFor(stmt: ForStmt, ws: Workspace): MatlabValue {
    const iterable = this.evalExpr(stmt.iterable, ws)
    let values: MatlabValue[]

    if (isMatrix(iterable)) {
      // Iterate over columns of the matrix (MATLAB behavior)
      const m = iterable as MatlabMatrix
      const size = m.data.size() as number[]
      if (size.length === 2 && size[0] === 1) {
        // Row vector: iterate elements
        values = []
        for (let j = 0; j < size[1]; j++) {
          values.push(m.data.get([0, j]) as number)
        }
      } else if (size.length === 2 && size[1] === 1) {
        // Column vector
        values = []
        for (let i = 0; i < size[0]; i++) {
          values.push(m.data.get([i, 0]) as number)
        }
      } else {
        // Matrix: iterate columns
        values = []
        for (let j = 0; j < size[1]; j++) {
          const col: number[] = []
          for (let i = 0; i < size[0]; i++) {
            col.push(m.data.get([i, j]) as number)
          }
          values.push({ data: m.data.clone().subset(/* would need column extraction */ 0) as any })
        }
      }
    } else if (isCellArray(iterable)) {
      values = (iterable as MatlabCellArray).cells
    } else {
      values = [iterable]
    }

    let lastValue: MatlabValue = null
    for (const val of values) {
      ws.set(stmt.variable.name, val)
      try {
        for (const s of stmt.body) {
          lastValue = this.execStatement(s, ws)
        }
      } catch (e) {
        if (e instanceof BreakException) break
        if (e instanceof ContinueException) continue
        throw e
      }
    }

    return lastValue
  }

  private execWhile(stmt: WhileStmt, ws: Workspace): MatlabValue {
    let lastValue: MatlabValue = null

    while (toLogical(this.evalExpr(stmt.condition, ws))) {
      try {
        for (const s of stmt.body) {
          lastValue = this.execStatement(s, ws)
        }
      } catch (e) {
        if (e instanceof BreakException) break
        if (e instanceof ContinueException) continue
        throw e
      }
    }

    return lastValue
  }

  private execSwitch(stmt: SwitchStmt, ws: Workspace): MatlabValue {
    const discriminant = this.evalExpr(stmt.discriminant, ws)
    let lastValue: MatlabValue = null

    for (const caseClause of stmt.cases) {
      for (const caseVal of caseClause.values) {
        const val = this.evalExpr(caseVal, ws)
        if (this.matlabEquals(discriminant, val)) {
          for (const s of caseClause.body) {
            lastValue = this.execStatement(s, ws)
          }
          return lastValue
        }
      }
    }

    if (stmt.otherwiseBody) {
      for (const s of stmt.otherwiseBody) {
        lastValue = this.execStatement(s, ws)
      }
    }

    return lastValue
  }

  private execTryCatch(stmt: TryCatchStmt, ws: Workspace): MatlabValue {
    try {
      return this.execBlock(stmt.tryBody, ws)
    } catch (e) {
      if (stmt.catchVar && stmt.catchBody) {
        ws.set(stmt.catchVar.name, (e as Error).message)
        return this.execBlock(stmt.catchBody, ws)
      }
      return null
    }
  }

  private execFunctionDef(stmt: FunctionDef, ws: Workspace): MatlabValue {
    const fn: MatlabFunction = {
      name: stmt.name,
      params: stmt.params,
      body: stmt.body,
      workspace: ws,
    }
    ws.set(stmt.name, fn)
    return null
  }

  private execBlock(stmts: Statement[], ws: Workspace): MatlabValue {
    let lastValue: MatlabValue = null
    for (const stmt of stmts) {
      lastValue = this.execStatement(stmt, ws)
    }
    return lastValue
  }

  // === Expression Evaluation ===

  private evalExpr(expr: Expression, ws: Workspace): MatlabValue {
    switch (expr.type) {
      case 'NumberLiteral': return this.evalNumber(expr as NumberLiteral)
      case 'StringLiteral': return processEscapes((expr as StringLiteral).value)
      case 'LogicalLiteral': return (expr as LogicalLiteral).value
      case 'MatrixLiteral': return this.evalMatrix(expr as MatrixLiteral, ws)
      case 'CellArrayLiteral': return this.evalCellArray(expr as CellArrayLiteral, ws)
      case 'Identifier': return this.evalIdentifier(expr as Identifier, ws)
      case 'FieldAccess': return this.evalFieldAccess(expr as FieldAccess, ws)
      case 'IndexExpr': return this.evalIndexExpr(expr as IndexExpr, ws)
      case 'CellIndexExpr': return this.evalCellIndexExpr(expr as CellIndexExpr, ws)
      case 'BinaryExpr': return this.evalBinary(expr as BinaryExpr, ws)
      case 'UnaryExpr': return this.evalUnary(expr as UnaryExpr, ws)
      case 'ColonExpr': return this.evalColon(expr as ColonExpr, ws)
      case 'TransposeExpr': return this.evalTranspose(expr as TransposeExpr, ws)
      case 'AnonymousFunc': return this.evalAnonymousFunc(expr as AnonymousFunc, ws)
      default:
        throw new Error(`Unknown expression type: ${(expr as any).type}`)
    }
  }

  private evalNumber(expr: NumberLiteral): MatlabValue {
    if (expr.isComplex) {
      const numPart = expr.raw.endsWith('i') || expr.raw.endsWith('j')
        ? expr.raw.slice(0, -1)
        : expr.raw
      const im = numPart === '' || numPart === '1' ? 1 : numPart === '-1' ? -1 : parseFloat(numPart)
      return complex(0, im) as any
    }
    return expr.value
  }

  private evalMatrix(expr: MatrixLiteral, ws: Workspace): MatlabMatrix {
    const data: number[][] = []
    for (const row of expr.rows) {
      const rowData: number[] = []
      for (const elem of row) {
        const val = this.evalExpr(elem, ws)
        if (isNumber(val)) {
          rowData.push(val)
        } else if (isComplex(val)) {
          // For now, use real part
          rowData.push((val as any).re)
        } else if (isMatrix(val)) {
          // Concatenate horizontally
          const m = (val as MatlabMatrix).data.toArray() as number[][]
          if (m.length === 1) {
            rowData.push(...m[0])
          } else {
            // Vertical concatenation handled by row structure
            rowData.push(m[0][0])
          }
        } else if (isLogical(val)) {
          rowData.push(val ? 1 : 0)
        } else {
          throw new Error(`Invalid matrix element: ${typeof val}`)
        }
      }
      data.push(rowData)
    }

    // Ensure all rows have same length
    const maxLen = Math.max(...data.map(r => r.length))
    for (const row of data) {
      while (row.length < maxLen) row.push(0)
    }

    return createMatrixFromData(data)
  }

  private evalCellArray(expr: CellArrayLiteral, ws: Workspace): MatlabCellArray {
    const cells: MatlabValue[] = []
    for (const row of expr.rows) {
      for (const elem of row) {
        cells.push(this.evalExpr(elem, ws))
      }
    }
    return { cells }
  }

  private evalIdentifier(expr: Identifier, ws: Workspace): MatlabValue {
    // Special: 'end' in indexing context is handled by caller
    if (expr.name === 'end') {
      // Return a sentinel that the caller handles
      return 'end' as any
    }
    return ws.get(expr.name)
  }

  private evalFieldAccess(expr: FieldAccess, ws: Workspace): MatlabValue {
    const obj = this.evalExpr(expr.object, ws)
    if (isStruct(obj)) {
      return obj.fields.get(expr.field) ?? null
    }
    throw new Error(`Cannot access field '${expr.field}' of non-struct`)
  }

  private evalIndexExpr(expr: IndexExpr, ws: Workspace): MatlabValue {
    let obj: MatlabValue
    try {
      obj = this.evalExpr(expr.object, ws)
    } catch (e) {
      // If identifier not found, try to resolve as .m file function
      if (expr.object.type === 'Identifier') {
        const name = (expr.object as Identifier).name
        const fn = this.resolveFunctionFromMFile(name)
        if (fn) {
          const args = expr.args.map(a => this.evalExpr(a, ws))
          return this.callFunction(fn, args)
        }
      }
      throw e
    }

    // If it's a function, call it
    if (isFunction(obj)) {
      const args = expr.args.map(a => this.evalExpr(a, ws))
      return this.callFunction(obj, args)
    }

    // If it's a built-in function (stored as a JS function)
    if (typeof obj === 'function') {
      const args = expr.args.map(a => this.evalExpr(a, ws))
      return (obj as Function)(...args)
    }

    // Matrix indexing
    if (isMatrix(obj)) {
      const indices = expr.args.map(a => this.evalExpr(a, ws))
      return indexMatrix(obj as MatlabMatrix, indices)
    }

    // Cell array indexing
    if (isCellArray(obj)) {
      const indices = expr.args.map(a => toScalar(this.evalExpr(a, ws)))
      return indexCellArray(obj as MatlabCellArray, indices)
    }

    // String indexing
    if (isString(obj)) {
      const idx = expr.args.map(a => toScalar(this.evalExpr(a, ws)))
      return (obj as string)[idx[0] - 1] ?? ''
    }

    throw new Error(`Cannot index ${typeof obj}`)
  }

  private evalCellIndexExpr(expr: CellIndexExpr, ws: Workspace): MatlabValue {
    const obj = this.evalExpr(expr.object, ws)
    if (isCellArray(obj)) {
      const indices = expr.args.map(a => toScalar(this.evalExpr(a, ws)))
      return (obj as MatlabCellArray).cells[indices[0] - 1] ?? null
    }
    throw new Error('Cell indexing on non-cell array')
  }

  private evalBinary(expr: BinaryExpr, ws: Workspace): MatlabValue {
    const left = this.evalExpr(expr.left, ws)
    const right = this.evalExpr(expr.right, ws)

    switch (expr.op) {
      case '+': return matlabAdd(left, right)
      case '-': return matlabSub(left, right)
      case '*': return matlabMul(left, right)
      case '/': return matlabDiv(left, right)
      case '\\': return matlabDiv(right, left) // A\b = inv(A)*b
      case '^': return matlabPow(left, right)
      case '.*': return matlabDotMul(left, right)
      case './': return matlabDotDiv(left, right)
      case '.\\': return matlabDotDiv(right, left)
      case '.^': return matlabDotPow(left, right)
      case '==': return matlabEq(left, right) as boolean
      case '~=': return matlabNeq(left, right) as boolean
      case '<': return matlabLt(left, right)
      case '>': return matlabGt(left, right)
      case '<=': return matlabLe(left, right)
      case '>=': return matlabGe(left, right)
      case '&': return toLogical(left) && toLogical(right)
      case '|': return toLogical(left) || toLogical(right)
      case '&&': return toLogical(left) && toLogical(right)
      case '||': return toLogical(left) || toLogical(right)
      default:
        throw new Error(`Unknown operator: ${expr.op}`)
    }
  }

  private evalUnary(expr: UnaryExpr, ws: Workspace): MatlabValue {
    const operand = this.evalExpr(expr.operand, ws)

    switch (expr.op) {
      case '-':
        if (isNumber(operand)) return -operand
        if (isMatrix(operand)) return { data: (operand as MatlabMatrix).data.clone().map(v => -(v as number)) }
        return -(operand as number)
      case '~':
        return !toLogical(operand)
      case '+':
        return operand
      default:
        throw new Error(`Unknown unary operator: ${expr.op}`)
    }
  }

  private evalColon(expr: ColonExpr, ws: Workspace): MatlabMatrix {
    const start = expr.start ? toScalar(this.evalExpr(expr.start, ws)) : 1
    const end = expr.end ? toScalar(this.evalExpr(expr.end, ws)) : 1
    const step = expr.step ? toScalar(this.evalExpr(expr.step, ws)) : 1
    return matlabColon(start, step, end)
  }

  private evalTranspose(expr: TransposeExpr, ws: Workspace): MatlabValue {
    const operand = this.evalExpr(expr.operand, ws)
    return matlabTranspose(operand, expr.conjugate)
  }

  private evalAnonymousFunc(expr: AnonymousFunc, ws: Workspace): MatlabFunction {
    return {
      name: '<anonymous>',
      params: expr.params,
      body: [{ type: 'ExprStatement', expression: expr.body, suppressOutput: true, line: 0, column: 0 } as ExprStatement],
      workspace: ws,
    }
  }

  // === Function Calling ===

  private callFunction(fn: MatlabFunction, args: MatlabValue[]): MatlabValue {
    const childWs = fn.workspace.createChild()

    // Bind parameters
    for (let i = 0; i < fn.params.length; i++) {
      childWs.setLocal(fn.params[i], args[i] ?? null)
    }

    this.insideFunctionDepth++
    try {
      let lastValue: MatlabValue = null
      for (const stmt of fn.body) {
        lastValue = this.execStatement(stmt, childWs)
      }
      return lastValue
    } catch (e) {
      if (e instanceof ReturnException) {
        return e.value
      }
      throw e
    } finally {
      this.insideFunctionDepth--
    }
  }

  private callUserFunction(fn: MatlabFunction, args: MatlabValue[]): MatlabValue | MatlabValue[] {
    const childWs = fn.workspace.createChild()

    for (let i = 0; i < fn.params.length; i++) {
      childWs.setLocal(fn.params[i], args[i] ?? null)
    }

    try {
      let lastValue: MatlabValue = null
      for (const stmt of fn.body) {
        lastValue = this.execStatement(stmt, childWs)
      }
      return lastValue
    } catch (e) {
      if (e instanceof ReturnException) {
        return e.value
      }
      throw e
    }
  }

  // === Helpers ===

  private resolveFunctionFromMFile(name: string): MatlabFunction | null {
    if (!this.fileResolver) return null

    // Search order: current directory (/) → searchPath directories
    const dirs = ['/', ...this.searchPath]

    for (const dir of dirs) {
      const path = dir === '/' ? `/${name}.m` : `${dir}/${name}.m`
      let content: string | null = null
      try { content = this.fileResolver(path) } catch {}
      if (!content) continue

      try {
        const tokens = tokenize(content)
        const program = parse(tokens)

        for (const stmt of program.body) {
          if (stmt.type === 'FunctionDef') {
            const fdef = stmt as FunctionDef
            if (fdef.name === name) {
              const fn: MatlabFunction = {
                name: fdef.name,
                params: fdef.params,
                body: fdef.body,
                workspace: this.globalWorkspace,
              }
              // Cache in workspace for future calls
              this.globalWorkspace.setLocal(name, fn)
              return fn
            }
          }
        }
      } catch {}
    }

    return null
  }

  private matlabEquals(a: MatlabValue, b: MatlabValue): boolean {
    if (isNumber(a) && isNumber(b)) return a === b
    if (isString(a) && isString(b)) return a === b
    if (isLogical(a) && isLogical(b)) return a === b
    if (isNumber(a) && isLogical(b)) return a === (b ? 1 : 0)
    if (isLogical(a) && isNumber(b)) return (a ? 1 : 0) === b
    return false
  }
}
