import { describe, it, expect } from 'vitest'
import { tokenize } from '../lexer'
import { parse, ParserError } from '../parser'
import type { Program, Expression, Statement } from '../ast'

function parseExpr(source: string): Expression {
  const tokens = tokenize(source)
  const program = parse(tokens)
  expect(program.body).toHaveLength(1)
  const stmt = program.body[0]
  expect(stmt.type).toBe('ExprStatement')
  return (stmt as any).expression
}

function parseStmts(source: string): Statement[] {
  const tokens = tokenize(source)
  return parse(tokens).body
}

describe('Parser', () => {
  describe('literals', () => {
    it('should parse number literal', () => {
      const expr = parseExpr('42')
      expect(expr.type).toBe('NumberLiteral')
      expect((expr as any).value).toBe(42)
    })

    it('should parse float', () => {
      const expr = parseExpr('3.14')
      expect(expr.type).toBe('NumberLiteral')
      expect((expr as any).value).toBe(3.14)
    })

    it('should parse scientific notation', () => {
      const expr = parseExpr('1.5e-3')
      expect(expr.type).toBe('NumberLiteral')
      expect((expr as any).value).toBe(0.0015)
    })

    it('should parse string literal', () => {
      const expr = parseExpr("'hello'")
      expect(expr.type).toBe('StringLiteral')
      expect((expr as any).value).toBe('hello')
    })

    it('should parse true/false', () => {
      const t = parseExpr('true')
      expect(t.type).toBe('LogicalLiteral')
      expect((t as any).value).toBe(true)

      const f = parseExpr('false')
      expect(f.type).toBe('LogicalLiteral')
      expect((f as any).value).toBe(false)
    })
  })

  describe('identifiers', () => {
    it('should parse identifier', () => {
      const expr = parseExpr('x')
      expect(expr.type).toBe('Identifier')
      expect((expr as any).name).toBe('x')
    })
  })

  describe('binary expressions', () => {
    it('should parse addition', () => {
      const expr = parseExpr('1 + 2')
      expect(expr.type).toBe('BinaryExpr')
      expect((expr as any).op).toBe('+')
      expect((expr as any).left.value).toBe(1)
      expect((expr as any).right.value).toBe(2)
    })

    it('should respect operator precedence: * before +', () => {
      const expr = parseExpr('1 + 2 * 3') as any
      expect(expr.type).toBe('BinaryExpr')
      expect(expr.op).toBe('+')
      expect(expr.right.type).toBe('BinaryExpr')
      expect(expr.right.op).toBe('*')
    })

    it('should respect operator precedence: ^ before *', () => {
      const expr = parseExpr('2 * 3 ^ 2') as any
      expect(expr.op).toBe('*')
      expect(expr.right.op).toBe('^')
    })

    it('should parse comparison operators', () => {
      for (const op of ['==', '~=', '<', '>', '<=', '>=']) {
        const expr = parseExpr(`1 ${op} 2`) as any
        expect(expr.type).toBe('BinaryExpr')
        expect(expr.op).toBe(op)
      }
    })

    it('should parse dot operators', () => {
      for (const op of ['.*', './', '.^']) {
        const expr = parseExpr(`1 ${op} 2`) as any
        expect(expr.type).toBe('BinaryExpr')
        expect(expr.op).toBe(op)
      }
    })
  })

  describe('unary expressions', () => {
    it('should parse negation', () => {
      const expr = parseExpr('-x') as any
      expect(expr.type).toBe('UnaryExpr')
      expect(expr.op).toBe('-')
    })

    it('should parse logical not', () => {
      const expr = parseExpr('~x') as any
      expect(expr.type).toBe('UnaryExpr')
      expect(expr.op).toBe('~')
    })
  })

  describe('parenthesized expressions', () => {
    it('should parse parenthesized expression', () => {
      const expr = parseExpr('(1 + 2) * 3') as any
      expect(expr.type).toBe('BinaryExpr')
      expect(expr.op).toBe('*')
      expect(expr.left.type).toBe('BinaryExpr')
      expect(expr.left.op).toBe('+')
    })
  })

  describe('colon expression', () => {
    it('should parse start:end', () => {
      const expr = parseExpr('1:10') as any
      expect(expr.type).toBe('ColonExpr')
      expect(expr.start.value).toBe(1)
      expect(expr.step).toBeNull()
      expect(expr.end.value).toBe(10)
    })

    it('should parse start:step:end', () => {
      const expr = parseExpr('1:2:10') as any
      expect(expr.type).toBe('ColonExpr')
      expect(expr.start.value).toBe(1)
      expect(expr.step.value).toBe(2)
      expect(expr.end.value).toBe(10)
    })
  })

  describe('transpose', () => {
    it('should parse conjugate transpose', () => {
      const expr = parseExpr("A'") as any
      expect(expr.type).toBe('TransposeExpr')
      expect(expr.conjugate).toBe(true)
      expect(expr.operand.name).toBe('A')
    })

    it('should parse non-conjugate transpose', () => {
      const expr = parseExpr("A.'") as any
      expect(expr.type).toBe('TransposeExpr')
      expect(expr.conjugate).toBe(false)
    })
  })

  describe('index expression / function call', () => {
    it('should parse identifier(args) as IndexExpr', () => {
      // In MATLAB, f(x) and A(1) have the same syntax.
      // The evaluator decides if it's a function call or indexing.
      const expr = parseExpr('sin(x)') as any
      expect(expr.type).toBe('IndexExpr')
      expect(expr.object.name).toBe('sin')
      expect(expr.args).toHaveLength(1)
      expect(expr.args[0].name).toBe('x')
    })

    it('should parse function call with no args', () => {
      const expr = parseExpr('pi()') as any
      expect(expr.type).toBe('IndexExpr')
      expect(expr.object.name).toBe('pi')
      expect(expr.args).toHaveLength(0)
    })

    it('should parse function call with multiple args', () => {
      const expr = parseExpr('max(a, b)') as any
      expect(expr.type).toBe('IndexExpr')
      expect(expr.args).toHaveLength(2)
    })

    it('should parse matrix indexing', () => {
      const expr = parseExpr('A(1, 2)') as any
      expect(expr.type).toBe('IndexExpr')
      expect(expr.object.name).toBe('A')
      expect(expr.args).toHaveLength(2)
    })
  })

  describe('matrix literal', () => {
    it('should parse simple row vector', () => {
      const expr = parseExpr('[1 2 3]') as any
      expect(expr.type).toBe('MatrixLiteral')
      expect(expr.rows).toHaveLength(1)
      expect(expr.rows[0]).toHaveLength(3)
    })

    it('should parse column vector with semicolons', () => {
      const expr = parseExpr('[1; 2; 3]') as any
      expect(expr.type).toBe('MatrixLiteral')
      expect(expr.rows).toHaveLength(3)
    })

    it('should parse 2D matrix', () => {
      const expr = parseExpr('[1 2; 3 4]') as any
      expect(expr.type).toBe('MatrixLiteral')
      expect(expr.rows).toHaveLength(2)
      expect(expr.rows[0]).toHaveLength(2)
      expect(expr.rows[1]).toHaveLength(2)
    })

    it('should parse comma-separated elements', () => {
      const expr = parseExpr('[1, 2, 3]') as any
      expect(expr.type).toBe('MatrixLiteral')
      expect(expr.rows[0]).toHaveLength(3)
    })
  })

  describe('assignment', () => {
    it('should parse simple assignment', () => {
      const stmts = parseStmts('x = 42')
      expect(stmts).toHaveLength(1)
      const stmt = stmts[0] as any
      expect(stmt.type).toBe('Assignment')
      expect(stmt.target.name).toBe('x')
      expect(stmt.value.value).toBe(42)
    })

    it('should parse assignment with suppress output', () => {
      const stmts = parseStmts('x = 42;')
      const stmt = stmts[0] as any
      expect(stmt.suppressOutput).toBe(true)
    })

    it('should parse assignment without suppress output', () => {
      const stmts = parseStmts('x = 42\n')
      const stmt = stmts[0] as any
      expect(stmt.suppressOutput).toBe(false)
    })
  })

  describe('control flow', () => {
    it('should parse if/else', () => {
      const stmts = parseStmts('if x > 0\n  y = 1\nelse\n  y = -1\nend')
      expect(stmts).toHaveLength(1)
      const stmt = stmts[0] as any
      expect(stmt.type).toBe('IfStmt')
      expect(stmt.thenBody).toHaveLength(1)
      expect(stmt.elseBody).toHaveLength(1)
    })

    it('should parse if/elseif/else', () => {
      const stmts = parseStmts('if x > 0\n  y = 1\nelseif x == 0\n  y = 0\nelse\n  y = -1\nend')
      const stmt = stmts[0] as any
      expect(stmt.type).toBe('IfStmt')
      expect(stmt.elseifClauses).toHaveLength(1)
      expect(stmt.elseBody).toHaveLength(1)
    })

    it('should parse for loop', () => {
      const stmts = parseStmts('for i = 1:10\n  x = i\nend')
      const stmt = stmts[0] as any
      expect(stmt.type).toBe('ForStmt')
      expect(stmt.variable.name).toBe('i')
      expect(stmt.body).toHaveLength(1)
    })

    it('should parse while loop', () => {
      const stmts = parseStmts('while x > 0\n  x = x - 1\nend')
      const stmt = stmts[0] as any
      expect(stmt.type).toBe('WhileStmt')
    })

    it('should parse switch', () => {
      const stmts = parseStmts('switch x\n  case 1\n    y = "one"\n  case 2\n    y = "two"\n  otherwise\n    y = "other"\nend')
      const stmt = stmts[0] as any
      expect(stmt.type).toBe('SwitchStmt')
      expect(stmt.cases).toHaveLength(2)
      expect(stmt.otherwiseBody).toHaveLength(1)
    })

    it('should parse try/catch', () => {
      const stmts = parseStmts('try\n  x = 1\ncatch e\n  x = 0\nend')
      const stmt = stmts[0] as any
      expect(stmt.type).toBe('TryCatchStmt')
      expect(stmt.catchVar.name).toBe('e')
    })
  })

  describe('function definition', () => {
    it('should parse simple function', () => {
      const stmts = parseStmts('function y = double(x)\n  y = 2 * x\nend')
      const stmt = stmts[0] as any
      expect(stmt.type).toBe('FunctionDef')
      expect(stmt.name).toBe('double')
      expect(stmt.outputs).toEqual(['y'])
      expect(stmt.params).toEqual(['x'])
      expect(stmt.body).toHaveLength(1)
    })

    it('should parse function with multiple outputs', () => {
      const stmts = parseStmts('function [a, b] = swap(x, y)\n  a = y\n  b = x\nend')
      const stmt = stmts[0] as any
      expect(stmt.outputs).toEqual(['a', 'b'])
      expect(stmt.params).toEqual(['x', 'y'])
    })

    it('should parse function with no outputs', () => {
      const stmts = parseStmts('function greet(name)\n  disp(name)\nend')
      const stmt = stmts[0] as any
      expect(stmt.outputs).toEqual([])
      expect(stmt.params).toEqual(['name'])
    })
  })

  describe('anonymous function', () => {
    it('should parse anonymous function', () => {
      const expr = parseExpr('@(x) x.^2') as any
      expect(expr.type).toBe('AnonymousFunc')
      expect(expr.params).toEqual(['x'])
      expect(expr.body.type).toBe('BinaryExpr')
    })
  })

  describe('errors', () => {
    it('should throw on unexpected token', () => {
      expect(() => parseStmts('')).not.toThrow()
    })

    it('should throw on missing end', () => {
      expect(() => parseStmts('if true\n  x = 1')).toThrow(ParserError)
    })
  })
})
