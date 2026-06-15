// MATLAB AST Node Types

export type NodeType =
  | 'Program'
  // Literals
  | 'NumberLiteral'
  | 'StringLiteral'
  | 'MatrixLiteral'
  | 'CellArrayLiteral'
  | 'LogicalLiteral'
  // Identifiers & Access
  | 'Identifier'
  | 'FieldAccess'
  | 'IndexExpr'
  | 'CellIndexExpr'
  // Expressions
  | 'BinaryExpr'
  | 'UnaryExpr'
  | 'ColonExpr'
  | 'TransposeExpr'
  | 'FunctionCall'
  | 'AnonymousFunc'
  // Statements
  | 'Assignment'
  | 'MultiAssignment'
  | 'ExprStatement'
  | 'IfStmt'
  | 'ForStmt'
  | 'WhileStmt'
  | 'SwitchStmt'
  | 'TryCatchStmt'
  | 'FunctionDef'
  | 'ReturnStmt'
  | 'BreakStmt'
  | 'ContinueStmt'

export interface BaseNode {
  type: NodeType
  line: number
  column: number
}

// === Program ===
export interface Program extends BaseNode {
  type: 'Program'
  body: Statement[]
}

// === Literals ===
export interface NumberLiteral extends BaseNode {
  type: 'NumberLiteral'
  value: number
  isComplex: boolean  // true if imaginary
  raw: string
}

export interface StringLiteral extends BaseNode {
  type: 'StringLiteral'
  value: string
  quoteStyle: 'single' | 'double'
}

export interface MatrixLiteral extends BaseNode {
  type: 'MatrixLiteral'
  rows: Expression[][]  // rows of expressions
}

export interface CellArrayLiteral extends BaseNode {
  type: 'CellArrayLiteral'
  rows: Expression[][]
}

export interface LogicalLiteral extends BaseNode {
  type: 'LogicalLiteral'
  value: boolean
}

// === Identifiers & Access ===
export interface Identifier extends BaseNode {
  type: 'Identifier'
  name: string
}

export interface FieldAccess extends BaseNode {
  type: 'FieldAccess'
  object: Expression
  field: string
}

export interface IndexExpr extends BaseNode {
  type: 'IndexExpr'
  object: Expression
  args: Expression[]  // A(i,j,...)
}

export interface CellIndexExpr extends BaseNode {
  type: 'CellIndexExpr'
  object: Expression
  args: Expression[]  // A{i,j,...}
}

// === Expressions ===
export type BinaryOp =
  | '+' | '-' | '*' | '/' | '\\' | '^'
  | '.*' | './' | '.\\' | '.^'
  | '==' | '~=' | '<' | '>' | '<=' | '>='
  | '&' | '|' | '&&' | '||'

export interface BinaryExpr extends BaseNode {
  type: 'BinaryExpr'
  op: BinaryOp
  left: Expression
  right: Expression
}

export type UnaryOp = '-' | '~' | '+'

export interface UnaryExpr extends BaseNode {
  type: 'UnaryExpr'
  op: UnaryOp
  operand: Expression
}

export interface ColonExpr extends BaseNode {
  type: 'ColonExpr'
  start: Expression | null   // null for bare ':' in indexing
  step: Expression | null    // null if step is omitted (default 1)
  end: Expression | null     // null for bare ':' in indexing
}

export interface TransposeExpr extends BaseNode {
  type: 'TransposeExpr'
  operand: Expression
  conjugate: boolean  // true for ' (ctranspose), false for .' (transpose)
}

export interface FunctionCall extends BaseNode {
  type: 'FunctionCall'
  name: string
  args: Expression[]
}

export interface AnonymousFunc extends BaseNode {
  type: 'AnonymousFunc'
  params: string[]
  body: Expression
}

// === Statements ===
export interface Assignment extends BaseNode {
  type: 'Assignment'
  target: Identifier | IndexExpr | FieldAccess
  value: Expression
  suppressOutput: boolean  // semicolon at end
}

export interface MultiAssignment extends BaseNode {
  type: 'MultiAssignment'
  targets: (Identifier | IndexExpr | FieldAccess)[]
  value: Expression
  suppressOutput: boolean
}

export interface ExprStatement extends BaseNode {
  type: 'ExprStatement'
  expression: Expression
  suppressOutput: boolean
}

export interface IfStmt extends BaseNode {
  type: 'IfStmt'
  condition: Expression
  thenBody: Statement[]
  elseifClauses: { condition: Expression; body: Statement[] }[]
  elseBody: Statement[] | null
}

export interface ForStmt extends BaseNode {
  type: 'ForStmt'
  variable: Identifier
  iterable: Expression
  body: Statement[]
}

export interface WhileStmt extends BaseNode {
  type: 'WhileStmt'
  condition: Expression
  body: Statement[]
}

export interface SwitchStmt extends BaseNode {
  type: 'SwitchStmt'
  discriminant: Expression
  cases: { values: Expression[]; body: Statement[] }[]
  otherwiseBody: Statement[] | null
}

export interface TryCatchStmt extends BaseNode {
  type: 'TryCatchStmt'
  tryBody: Statement[]
  catchVar: Identifier | null
  catchBody: Statement[] | null
}

export interface FunctionDef extends BaseNode {
  type: 'FunctionDef'
  name: string
  outputs: string[]
  params: string[]
  body: Statement[]
}

export interface ReturnStmt extends BaseNode {
  type: 'ReturnStmt'
}

export interface BreakStmt extends BaseNode {
  type: 'BreakStmt'
}

export interface ContinueStmt extends BaseNode {
  type: 'ContinueStmt'
}

// === Union Types ===
export type Expression =
  | NumberLiteral
  | StringLiteral
  | MatrixLiteral
  | CellArrayLiteral
  | LogicalLiteral
  | Identifier
  | FieldAccess
  | IndexExpr
  | CellIndexExpr
  | BinaryExpr
  | UnaryExpr
  | ColonExpr
  | TransposeExpr
  | FunctionCall
  | AnonymousFunc

export type Statement =
  | Assignment
  | MultiAssignment
  | ExprStatement
  | IfStmt
  | ForStmt
  | WhileStmt
  | SwitchStmt
  | TryCatchStmt
  | FunctionDef
  | ReturnStmt
  | BreakStmt
  | ContinueStmt

export type ASTNode = Program | Expression | Statement
