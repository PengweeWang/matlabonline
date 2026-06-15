// MATLAB Parser - Recursive Descent

import type { Token } from './lexer'
import { TokenType } from './lexer'
import type {
  Program, Statement, Expression, ASTNode,
  NumberLiteral, StringLiteral, MatrixLiteral, CellArrayLiteral, LogicalLiteral,
  Identifier, FieldAccess, IndexExpr, CellIndexExpr,
  BinaryExpr, UnaryExpr, ColonExpr, TransposeExpr, FunctionCall, AnonymousFunc,
  Assignment, MultiAssignment, ExprStatement,
  IfStmt, ForStmt, WhileStmt, SwitchStmt, TryCatchStmt,
  FunctionDef, ReturnStmt, BreakStmt, ContinueStmt,
  BinaryOp, UnaryOp,
} from './ast'

export class ParserError extends Error {
  line: number
  column: number
  constructor(message: string, line: number, column: number) {
    super(`${message} (line ${line}, col ${column})`)
    this.name = 'ParserError'
    this.line = line
    this.column = column
  }
}

export class Parser {
  private tokens: Token[]
  private pos: number = 0

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  parse(): Program {
    const body = this.parseStatementList()
    this.expect(TokenType.EOF)
    return {
      type: 'Program',
      body,
      line: 1,
      column: 1,
    }
  }

  // === Token Helpers ===

  private peek(): Token {
    return this.tokens[this.pos] || { type: TokenType.EOF, value: '', line: 0, column: 0 }
  }

  private peekNext(): Token {
    return this.tokens[this.pos + 1] || { type: TokenType.EOF, value: '', line: 0, column: 0 }
  }

  private advance(): Token {
    const token = this.tokens[this.pos]
    this.pos++
    return token
  }

  private expect(type: TokenType): Token {
    const token = this.peek()
    if (token.type !== type) {
      throw new ParserError(
        `Expected ${type} but got ${token.type} ("${token.value}")`,
        token.line,
        token.column
      )
    }
    return this.advance()
  }

  private match(type: TokenType): boolean {
    if (this.peek().type === type) {
      this.advance()
      return true
    }
    return false
  }

  private skipNewlines(): void {
    while (this.peek().type === TokenType.NEWLINE) {
      this.advance()
    }
  }

  private isStatementSeparator(): boolean {
    const t = this.peek().type
    return t === TokenType.NEWLINE || t === TokenType.SEMICOLON || t === TokenType.COMMA || t === TokenType.EOF
  }

  private skipStatementSeparator(): void {
    this.skipNewlines()
    if (this.peek().type === TokenType.SEMICOLON || this.peek().type === TokenType.COMMA) {
      this.advance()
      this.skipNewlines()
    }
  }

  // === Statement Parsing ===

  private parseStatementList(): Statement[] {
    const stmts: Statement[] = []
    this.skipNewlines()

    while (this.peek().type !== TokenType.EOF &&
           this.peek().type !== TokenType.END &&
           this.peek().type !== TokenType.ELSEIF &&
           this.peek().type !== TokenType.ELSE &&
           this.peek().type !== TokenType.OTHERWISE &&
           this.peek().type !== TokenType.CASE &&
           this.peek().type !== TokenType.CATCH) {
      const stmt = this.parseStatement()
      if (stmt) {
        stmts.push(stmt)
      }
      this.skipStatementSeparator()
    }

    return stmts
  }

  private parseStatement(): Statement | null {
    this.skipNewlines()
    const token = this.peek()

    switch (token.type) {
      case TokenType.IF:
        return this.parseIf()
      case TokenType.FOR:
        return this.parseFor()
      case TokenType.WHILE:
        return this.parseWhile()
      case TokenType.SWITCH:
        return this.parseSwitch()
      case TokenType.TRY:
        return this.parseTryCatch()
      case TokenType.FUNCTION:
        return this.parseFunctionDef()
      case TokenType.RETURN:
        this.advance()
        return { type: 'ReturnStmt', line: token.line, column: token.column }
      case TokenType.BREAK:
        this.advance()
        return { type: 'BreakStmt', line: token.line, column: token.column }
      case TokenType.CONTINUE:
        this.advance()
        return { type: 'ContinueStmt', line: token.line, column: token.column }
      default:
        return this.parseExprOrAssignment()
    }
  }

  private parseExprOrAssignment(): Statement {
    const token = this.peek()
    const suppressOutput = this.willEndWithSemicolon()

    // Check for multi-assignment: [a, b, c] = expr
    // Only if the bracket contents are simple identifiers followed by =
    if (token.type === TokenType.LBRACKET && this.isMultiAssignmentLHS()) {
      return this.parseMultiAssignment(suppressOutput)
    }

    // Check for command-style syntax: IDENTIFIER IDENTIFIER|STRING ...
    // e.g., grid on, hold on, xlabel 'text'
    if (token.type === TokenType.IDENTIFIER && this.isCommandStyleSyntax()) {
      return this.parseCommandStyleCall(suppressOutput)
    }

    // Parse as expression
    const expr = this.parseExpression()

    // Check if it's an assignment: expr = value
    if (this.peek().type === TokenType.ASSIGN) {
      this.advance() // consume =
      const value = this.parseExpression()
      return {
        type: 'Assignment',
        target: expr as Identifier | IndexExpr | FieldAccess,
        value,
        suppressOutput,
        line: token.line,
        column: token.column,
      } as Assignment
    }

    return {
      type: 'ExprStatement',
      expression: expr,
      suppressOutput,
      line: token.line,
      column: token.column,
    } as ExprStatement
  }

  private isCommandStyleSyntax(): boolean {
    // Look ahead: IDENTIFIER (IDENTIFIER|STRING)+ followed by NEWLINE/SEMICOLON/EOF
    // Must be on the same line, no operators between args
    if (this.pos + 1 >= this.tokens.length) return false
    const next = this.tokens[this.pos + 1]
    if (next.type !== TokenType.IDENTIFIER && next.type !== TokenType.STRING) return false

    // Check that the args don't contain = (which would be assignment)
    let i = this.pos + 1
    while (i < this.tokens.length) {
      const t = this.tokens[i]
      if (t.type === TokenType.NEWLINE || t.type === TokenType.SEMICOLON || t.type === TokenType.EOF) break
      if (t.type === TokenType.ASSIGN) return false // not command style, might be assignment
      i++
    }
    return true
  }

  private parseCommandStyleCall(suppressOutput: boolean): ExprStatement {
    const token = this.peek()
    const funcName = this.advance() // consume function name identifier

    const args: Expression[] = []
    // Collect arguments: bare identifiers and strings become string literals
    while (this.pos < this.tokens.length) {
      const t = this.peek()
      if (t.type === TokenType.NEWLINE || t.type === TokenType.SEMICOLON || t.type === TokenType.EOF) break
      if (t.type === TokenType.IDENTIFIER) {
        this.advance()
        args.push({
          type: 'StringLiteral',
          value: t.value,
          quoteStyle: 'single',
          line: t.line,
          column: t.column,
        } as StringLiteral)
      } else if (t.type === TokenType.STRING) {
        this.advance()
        args.push({
          type: 'StringLiteral',
          value: t.value,
          quoteStyle: 'single',
          line: t.line,
          column: t.column,
        } as StringLiteral)
      } else if (t.type === TokenType.NUMBER) {
        this.advance()
        args.push({
          type: 'NumberLiteral',
          value: parseFloat(t.value),
          isComplex: false,
          raw: t.value,
          line: t.line,
          column: t.column,
        } as NumberLiteral)
      } else {
        break
      }
    }

    const funcExpr: Identifier = {
      type: 'Identifier',
      name: funcName.value,
      line: funcName.line,
      column: funcName.column,
    }

    const callExpr: IndexExpr = {
      type: 'IndexExpr',
      object: funcExpr,
      args,
      line: token.line,
      column: token.column,
    }

    return {
      type: 'ExprStatement',
      expression: callExpr,
      suppressOutput,
      line: token.line,
      column: token.column,
    } as ExprStatement
  }

  private isMultiAssignmentLHS(): boolean {
    // Look ahead: [ IDENTIFIER (, IDENTIFIER)* ] =
    // If we see NUMBER, STRING, or no = after ], it's a matrix literal
    let i = this.pos + 1 // skip [
    if (this.tokens[i]?.type !== TokenType.IDENTIFIER) return false
    i++
    while (this.tokens[i]?.type === TokenType.COMMA) {
      i++
      if (this.tokens[i]?.type !== TokenType.IDENTIFIER) return false
      i++
    }
    return this.tokens[i]?.type === TokenType.RBRACKET &&
           this.tokens[i + 1]?.type === TokenType.ASSIGN
  }

  private willEndWithSemicolon(): boolean {
    // Look ahead to see if this statement ends with ;
    // We scan forward counting brackets/parens
    let i = this.pos
    let depth = 0
    while (i < this.tokens.length) {
      const t = this.tokens[i]
      if (t.type === TokenType.LPAREN || t.type === TokenType.LBRACKET || t.type === TokenType.LBRACE) {
        depth++
      } else if (t.type === TokenType.RPAREN || t.type === TokenType.RBRACKET || t.type === TokenType.RBRACE) {
        depth--
      } else if (depth === 0 && (t.type === TokenType.SEMICOLON || t.type === TokenType.NEWLINE || t.type === TokenType.COMMA || t.type === TokenType.EOF)) {
        return t.type === TokenType.SEMICOLON
      }
      i++
    }
    return false
  }

  private parseMultiAssignment(suppressOutput: boolean): MultiAssignment {
    const token = this.peek()
    this.expect(TokenType.LBRACKET)
    const targets: (Identifier | IndexExpr | FieldAccess)[] = []

    while (this.peek().type !== TokenType.RBRACKET) {
      const expr = this.parsePrimary()
      targets.push(expr as Identifier | IndexExpr | FieldAccess)
      if (this.peek().type === TokenType.COMMA) {
        this.advance()
      }
    }
    this.expect(TokenType.RBRACKET)
    this.expect(TokenType.ASSIGN)
    const value = this.parseExpression()

    return {
      type: 'MultiAssignment',
      targets,
      value,
      suppressOutput,
      line: token.line,
      column: token.column,
    }
  }

  // === Control Flow ===

  private parseIf(): IfStmt {
    const token = this.peek()
    this.expect(TokenType.IF)
    const condition = this.parseExpression()
    this.skipStatementSeparator()
    const thenBody = this.parseStatementList()

    const elseifClauses: { condition: Expression; body: Statement[] }[] = []
    while (this.peek().type === TokenType.ELSEIF) {
      this.advance()
      const elseifCond = this.parseExpression()
      this.skipStatementSeparator()
      const elseifBody = this.parseStatementList()
      elseifClauses.push({ condition: elseifCond, body: elseifBody })
    }

    let elseBody: Statement[] | null = null
    if (this.peek().type === TokenType.ELSE) {
      this.advance()
      this.skipStatementSeparator()
      elseBody = this.parseStatementList()
    }

    this.expect(TokenType.END)

    return {
      type: 'IfStmt',
      condition,
      thenBody,
      elseifClauses,
      elseBody,
      line: token.line,
      column: token.column,
    }
  }

  private parseFor(): ForStmt {
    const token = this.peek()
    this.expect(TokenType.FOR)
    const varToken = this.expect(TokenType.IDENTIFIER)
    const variable: Identifier = {
      type: 'Identifier',
      name: varToken.value,
      line: varToken.line,
      column: varToken.column,
    }
    this.expect(TokenType.ASSIGN)
    const iterable = this.parseExpression()
    this.skipStatementSeparator()
    const body = this.parseStatementList()
    this.expect(TokenType.END)

    return {
      type: 'ForStmt',
      variable,
      iterable,
      body,
      line: token.line,
      column: token.column,
    }
  }

  private parseWhile(): WhileStmt {
    const token = this.peek()
    this.expect(TokenType.WHILE)
    const condition = this.parseExpression()
    this.skipStatementSeparator()
    const body = this.parseStatementList()
    this.expect(TokenType.END)

    return {
      type: 'WhileStmt',
      condition,
      body,
      line: token.line,
      column: token.column,
    }
  }

  private parseSwitch(): SwitchStmt {
    const token = this.peek()
    this.expect(TokenType.SWITCH)
    const discriminant = this.parseExpression()
    this.skipStatementSeparator()

    const cases: { values: Expression[]; body: Statement[] }[] = []
    while (this.peek().type === TokenType.CASE) {
      this.advance()
      const values: Expression[] = [this.parseExpression()]
      this.skipStatementSeparator()
      const body = this.parseStatementList()
      cases.push({ values, body })
    }

    let otherwiseBody: Statement[] | null = null
    if (this.peek().type === TokenType.OTHERWISE) {
      this.advance()
      this.skipStatementSeparator()
      otherwiseBody = this.parseStatementList()
    }

    this.expect(TokenType.END)

    return {
      type: 'SwitchStmt',
      discriminant,
      cases,
      otherwiseBody,
      line: token.line,
      column: token.column,
    }
  }

  private parseTryCatch(): TryCatchStmt {
    const token = this.peek()
    this.expect(TokenType.TRY)
    this.skipStatementSeparator()
    const tryBody = this.parseStatementList()

    let catchVar: Identifier | null = null
    let catchBody: Statement[] | null = null

    if (this.peek().type === TokenType.CATCH) {
      this.advance()
      // Optional catch variable: catch e
      if (this.peek().type === TokenType.IDENTIFIER) {
        const varToken = this.advance()
        catchVar = {
          type: 'Identifier',
          name: varToken.value,
          line: varToken.line,
          column: varToken.column,
        }
      }
      this.skipStatementSeparator()
      catchBody = this.parseStatementList()
    }

    this.expect(TokenType.END)

    return {
      type: 'TryCatchStmt',
      tryBody,
      catchVar,
      catchBody,
      line: token.line,
      column: token.column,
    }
  }

  private parseFunctionDef(): FunctionDef {
    const token = this.peek()
    this.expect(TokenType.FUNCTION)

    // Parse outputs: [a, b] or a
    let outputs: string[] = []
    if (this.peek().type === TokenType.LBRACKET) {
      this.advance()
      while (this.peek().type !== TokenType.RBRACKET) {
        outputs.push(this.expect(TokenType.IDENTIFIER).value)
        if (this.peek().type === TokenType.COMMA) this.advance()
      }
      this.expect(TokenType.RBRACKET)
      this.expect(TokenType.ASSIGN)
    } else if (this.peek().type === TokenType.IDENTIFIER &&
               this.peekNext().type === TokenType.ASSIGN) {
      outputs.push(this.expect(TokenType.IDENTIFIER).value)
      this.expect(TokenType.ASSIGN)
    }

    // Parse function name
    const name = this.expect(TokenType.IDENTIFIER).value

    // Parse parameters: (a, b, c)
    let params: string[] = []
    if (this.peek().type === TokenType.LPAREN) {
      this.advance()
      while (this.peek().type !== TokenType.RPAREN) {
        params.push(this.expect(TokenType.IDENTIFIER).value)
        if (this.peek().type === TokenType.COMMA) this.advance()
      }
      this.expect(TokenType.RPAREN)
    }

    this.skipStatementSeparator()
    const body = this.parseStatementList()
    this.expect(TokenType.END)

    return {
      type: 'FunctionDef',
      name,
      outputs,
      params,
      body,
      line: token.line,
      column: token.column,
    }
  }

  // === Expression Parsing (Operator Precedence) ===
  // Precedence (low to high):
  // 1. || (short-circuit or)
  // 2. && (short-circuit and)
  // 3. | (element-wise or)
  // 4. & (element-wise and)
  // 5. ==, ~=, <, >, <=, >= (comparison)
  // 6. :, colon (range)
  // 7. +, - (addition)
  // 8. *, /, \ (multiplication)
  // 9. .*, ./, .\ (element-wise multiply)
  // 10. ^ (power)
  // 11. .^ (element-wise power)
  // 12. Unary: -, ~, +
  // 13. Transpose: ', .'
  // 14. Postfix: (), {}, .

  private parseExpression(): Expression {
    return this.parseOr()
  }

  private parseOr(): Expression {
    let left = this.parseAnd()
    while (this.peek().type === TokenType.SHORT_OR || this.peek().type === TokenType.OR) {
      const op = this.advance().type === TokenType.SHORT_OR ? '||' : '|'
      const right = this.parseAnd()
      left = this.makeBinaryOp(op as BinaryOp, left, right)
    }
    return left
  }

  private parseAnd(): Expression {
    let left = this.parseBitOr()
    while (this.peek().type === TokenType.SHORT_AND || this.peek().type === TokenType.AND) {
      const op = this.advance().type === TokenType.SHORT_AND ? '&&' : '&'
      const right = this.parseBitOr()
      left = this.makeBinaryOp(op as BinaryOp, left, right)
    }
    return left
  }

  private parseBitOr(): Expression {
    // MATLAB doesn't have bitwise OR separate from logical OR for now
    return this.parseComparison()
  }

  private parseComparison(): Expression {
    let left = this.parseColon()
    const compOps: Record<TokenType, BinaryOp> = {
      [TokenType.EQ]: '==',
      [TokenType.NEQ]: '~=',
      [TokenType.LT]: '<',
      [TokenType.GT]: '>',
      [TokenType.LE]: '<=',
      [TokenType.GE]: '>=',
    }
    while (this.peek().type in compOps) {
      const op = compOps[this.advance().type]
      const right = this.parseColon()
      left = this.makeBinaryOp(op, left, right)
    }
    return left
  }

  private parseColon(): Expression {
    let left = this.parseAddSub()

    if (this.peek().type === TokenType.COLON) {
      this.advance()
      const step = this.parseAddSub()
      if (this.peek().type === TokenType.COLON) {
        this.advance()
        const end = this.parseAddSub()
        return {
          type: 'ColonExpr',
          start: left,
          step,
          end,
          line: left.line,
          column: left.column,
        } as ColonExpr
      }
      return {
        type: 'ColonExpr',
        start: left,
        step: null,
        end: step,
        line: left.line,
        column: left.column,
      } as ColonExpr
    }

    return left
  }

  private parseAddSub(): Expression {
    let left = this.parseMulDiv()
    while (this.peek().type === TokenType.PLUS || this.peek().type === TokenType.MINUS) {
      const op = this.advance().type === TokenType.PLUS ? '+' : '-'
      const right = this.parseMulDiv()
      left = this.makeBinaryOp(op as BinaryOp, left, right)
    }
    return left
  }

  private parseMulDiv(): Expression {
    let left = this.parseElementWiseMul()
    while (
      this.peek().type === TokenType.STAR ||
      this.peek().type === TokenType.SLASH ||
      this.peek().type === TokenType.BACKSLASH
    ) {
      const t = this.advance()
      const op: BinaryOp = t.type === TokenType.STAR ? '*' : t.type === TokenType.SLASH ? '/' : '\\'
      const right = this.parseElementWiseMul()
      left = this.makeBinaryOp(op, left, right)
    }
    return left
  }

  private parseElementWiseMul(): Expression {
    let left = this.parsePower()
    while (
      this.peek().type === TokenType.DOT_STAR ||
      this.peek().type === TokenType.DOT_SLASH ||
      this.peek().type === TokenType.DOT_BACKSLASH
    ) {
      const t = this.advance()
      const op: BinaryOp = t.type === TokenType.DOT_STAR ? '.*' : t.type === TokenType.DOT_SLASH ? './' : '.\\'
      const right = this.parsePower()
      left = this.makeBinaryOp(op, left, right)
    }
    return left
  }

  private parsePower(): Expression {
    let left = this.parseUnary()
    if (this.peek().type === TokenType.CARET || this.peek().type === TokenType.DOT_CARET) {
      const op: BinaryOp = this.advance().type === TokenType.CARET ? '^' : '.^'
      const right = this.parseUnary()  // Right-associative, but for simplicity
      left = this.makeBinaryOp(op, left, right)
    }
    return left
  }

  private parseUnary(): Expression {
    const token = this.peek()

    if (token.type === TokenType.MINUS) {
      this.advance()
      const operand = this.parseUnary()
      return {
        type: 'UnaryExpr',
        op: '-',
        operand,
        line: token.line,
        column: token.column,
      } as UnaryExpr
    }

    if (token.type === TokenType.NOT) {
      this.advance()
      const operand = this.parseUnary()
      return {
        type: 'UnaryExpr',
        op: '~',
        operand,
        line: token.line,
        column: token.column,
      } as UnaryExpr
    }

    if (token.type === TokenType.PLUS) {
      this.advance()
      return this.parseUnary() // Unary + is a no-op
    }

    return this.parsePostfix()
  }

  private parsePostfix(): Expression {
    let expr = this.parsePrimary()

    while (true) {
      const token = this.peek()

      // Transpose: ' or .'
      if (token.type === TokenType.TRANSPOSE || token.type === TokenType.DOT_TRANSPOSE) {
        this.advance()
        expr = {
          type: 'TransposeExpr',
          operand: expr,
          conjugate: token.type === TokenType.TRANSPOSE,
          line: token.line,
          column: token.column,
        } as TransposeExpr
        continue
      }

      // Parenthesis index or function call: expr(...)
      // In MATLAB, f(x) and A(x) have the same syntax.
      // The evaluator decides based on whether f is a function or variable.
      if (token.type === TokenType.LPAREN) {
        this.advance()
        const args = this.parseArgList()
        this.expect(TokenType.RPAREN)

        expr = {
          type: 'IndexExpr',
          object: expr,
          args,
          line: token.line,
          column: token.column,
        } as IndexExpr
        continue
      }

      // Cell index: expr{...}
      if (token.type === TokenType.LBRACE) {
        this.advance()
        const args = this.parseArgList()
        this.expect(TokenType.RBRACE)
        expr = {
          type: 'CellIndexExpr',
          object: expr,
          args,
          line: token.line,
          column: token.column,
        } as CellIndexExpr
        continue
      }

      // Field access: expr.field
      if (token.type === TokenType.DOT) {
        this.advance()
        const field = this.expect(TokenType.IDENTIFIER).value
        expr = {
          type: 'FieldAccess',
          object: expr,
          field,
          line: token.line,
          column: token.column,
        } as FieldAccess
        continue
      }

      break
    }

    return expr
  }

  private parsePrimary(): Expression {
    const token = this.peek()

    switch (token.type) {
      case TokenType.NUMBER: {
        this.advance()
        const raw = token.value
        const isComplex = raw.endsWith('i') || raw.endsWith('j')
        let value: number
        if (isComplex) {
          const numPart = raw.slice(0, -1)
          value = numPart === '' || numPart === '1' ? 1 : parseFloat(numPart)
        } else if (raw.startsWith('0x') || raw.startsWith('0X')) {
          value = parseInt(raw, 16)
        } else {
          value = parseFloat(raw)
        }
        return {
          type: 'NumberLiteral',
          value,
          isComplex,
          raw,
          line: token.line,
          column: token.column,
        } as NumberLiteral
      }

      case TokenType.STRING: {
        this.advance()
        return {
          type: 'StringLiteral',
          value: token.value,
          quoteStyle: token.value.length === 1 ? 'single' : 'double', // simplified
          line: token.line,
          column: token.column,
        } as StringLiteral
      }

      case TokenType.TRUE:
        this.advance()
        return {
          type: 'LogicalLiteral',
          value: true,
          line: token.line,
          column: token.column,
        } as LogicalLiteral

      case TokenType.FALSE:
        this.advance()
        return {
          type: 'LogicalLiteral',
          value: false,
          line: token.line,
          column: token.column,
        } as LogicalLiteral

      case TokenType.IDENTIFIER: {
        this.advance()
        return {
          type: 'Identifier',
          name: token.value,
          line: token.line,
          column: token.column,
        } as Identifier
      }

      case TokenType.LPAREN: {
        this.advance()
        const expr = this.parseExpression()
        this.expect(TokenType.RPAREN)
        return expr
      }

      case TokenType.LBRACKET: {
        return this.parseMatrixLiteral()
      }

      case TokenType.LBRACE: {
        return this.parseCellArrayLiteral()
      }

      case TokenType.AT: {
        // Anonymous function: @(args) body
        return this.parseAnonymousFunc()
      }

      case TokenType.END: {
        // 'end' used as an expression in indexing context
        this.advance()
        return {
          type: 'Identifier',
          name: 'end',
          line: token.line,
          column: token.column,
        } as Identifier
      }

      case TokenType.COLON: {
        // Bare ':' in indexing context means "all elements"
        this.advance()
        return {
          type: 'StringLiteral',
          value: ':',
          quoteStyle: 'single',
          line: token.line,
          column: token.column,
        } as StringLiteral
      }

      default:
        throw new ParserError(
          `Unexpected token ${token.type} ("${token.value}")`,
          token.line,
          token.column
        )
    }
  }

  private parseMatrixLiteral(): MatrixLiteral {
    const token = this.peek()
    this.expect(TokenType.LBRACKET)
    const rows: Expression[][] = []

    if (this.peek().type !== TokenType.RBRACKET) {
      // Parse first row
      rows.push(this.parseMatrixRow())

      // Parse subsequent rows separated by ;
      while (this.peek().type === TokenType.SEMICOLON) {
        this.advance()
        if (this.peek().type === TokenType.RBRACKET) break
        rows.push(this.parseMatrixRow())
      }
    }

    this.expect(TokenType.RBRACKET)

    return {
      type: 'MatrixLiteral',
      rows,
      line: token.line,
      column: token.column,
    }
  }

  private parseMatrixRow(): Expression[] {
    const elements: Expression[] = []

    // Parse elements separated by whitespace or comma
    while (this.peek().type !== TokenType.RBRACKET &&
           this.peek().type !== TokenType.SEMICOLON &&
           this.peek().type !== TokenType.RBRACE &&
           this.peek().type !== TokenType.EOF) {
      elements.push(this.parseExpression())
      if (this.peek().type === TokenType.COMMA) {
        this.advance()
      } else if (this.peek().type === TokenType.RBRACKET || this.peek().type === TokenType.SEMICOLON) {
        break
      }
    }

    return elements
  }

  private parseCellArrayLiteral(): CellArrayLiteral {
    const token = this.peek()
    this.expect(TokenType.LBRACE)
    const rows: Expression[][] = []

    if (this.peek().type !== TokenType.RBRACE) {
      rows.push(this.parseMatrixRow())
      while (this.peek().type === TokenType.SEMICOLON) {
        this.advance()
        if (this.peek().type === TokenType.RBRACE) break
        rows.push(this.parseMatrixRow())
      }
    }

    this.expect(TokenType.RBRACE)

    return {
      type: 'CellArrayLiteral',
      rows,
      line: token.line,
      column: token.column,
    }
  }

  private parseAnonymousFunc(): AnonymousFunc {
    const token = this.peek()
    this.expect(TokenType.AT)
    this.expect(TokenType.LPAREN)

    const params: string[] = []
    while (this.peek().type !== TokenType.RPAREN) {
      params.push(this.expect(TokenType.IDENTIFIER).value)
      if (this.peek().type === TokenType.COMMA) this.advance()
    }
    this.expect(TokenType.RPAREN)

    const body = this.parseExpression()

    return {
      type: 'AnonymousFunc',
      params,
      body,
      line: token.line,
      column: token.column,
    }
  }

  private parseArgList(): Expression[] {
    const args: Expression[] = []

    if (this.peek().type === TokenType.RPAREN || this.peek().type === TokenType.RBRACE) {
      return args
    }

    args.push(this.parseExpression())
    while (this.peek().type === TokenType.COMMA) {
      this.advance()
      args.push(this.parseExpression())
    }

    return args
  }

  private makeBinaryOp(op: BinaryOp, left: Expression, right: Expression): BinaryExpr {
    return {
      type: 'BinaryExpr',
      op,
      left,
      right,
      line: left.line,
      column: left.column,
    }
  }
}

export function parse(tokens: Token[]): Program {
  const parser = new Parser(tokens)
  return parser.parse()
}
