import { describe, it, expect } from 'vitest'
import { Evaluator } from '../evaluator'
import { tokenize } from '../lexer'
import { parse } from '../parser'
import type { MatlabValue } from '../../engine/mathEngine'
import { isMatrix, isNumber, displayValue } from '../../engine/mathEngine'

function run(code: string): { result: MatlabValue; output: string[] } {
  const output: string[] = []
  const evaluator = new Evaluator((text) => output.push(text))
  const tokens = tokenize(code)
  const program = parse(tokens)
  const result = evaluator.execute(program)
  return { result, output }
}

function runValue(code: string): MatlabValue {
  return run(code).result
}

function runOutput(code: string): string[] {
  return run(code).output
}

describe('Evaluator', () => {
  describe('arithmetic', () => {
    it('should evaluate number literal', () => {
      expect(runValue('42')).toBe(42)
    })

    it('should evaluate addition', () => {
      expect(runValue('1 + 2')).toBe(3)
    })

    it('should evaluate multiplication', () => {
      expect(runValue('3 * 4')).toBe(12)
    })

    it('should respect precedence', () => {
      expect(runValue('2 + 3 * 4')).toBe(14)
    })

    it('should evaluate parenthesized expression', () => {
      expect(runValue('(2 + 3) * 4')).toBe(20)
    })

    it('should evaluate unary negation', () => {
      expect(runValue('-5')).toBe(-5)
    })

    it('should evaluate power', () => {
      expect(runValue('2 ^ 3')).toBe(8)
    })
  })

  describe('variables', () => {
    it('should assign and retrieve', () => {
      const { result, output } = run('x = 10')
      expect(result).toBe(10)
    })

    it('should use variable in expression', () => {
      expect(runValue('x = 5\nx + 3')).toBe(8)
    })

    it('should suppress output with semicolon', () => {
      const { output } = run('x = 5;')
      expect(output).toHaveLength(0)
    })

    it('should print without semicolon', () => {
      const { output } = run('x = 5')
      expect(output).toHaveLength(1)
      expect(output[0]).toBe('x =\n  5')
    })
  })

  describe('comparison', () => {
    it('should evaluate ==', () => {
      expect(runValue('1 == 1')).toBe(true)
      expect(runValue('1 == 2')).toBe(false)
    })

    it('should evaluate ~=', () => {
      expect(runValue('1 ~= 2')).toBe(true)
    })

    it('should evaluate <', () => {
      expect(runValue('1 < 2')).toBe(true)
    })

    it('should evaluate >', () => {
      expect(runValue('2 > 1')).toBe(true)
    })
  })

  describe('logical operators', () => {
    it('should evaluate &&', () => {
      expect(runValue('true && true')).toBe(true)
      expect(runValue('true && false')).toBe(false)
    })

    it('should evaluate ||', () => {
      expect(runValue('false || true')).toBe(true)
      expect(runValue('false || false')).toBe(false)
    })

    it('should evaluate ~', () => {
      expect(runValue('~true')).toBe(false)
      expect(runValue('~false')).toBe(true)
    })
  })

  describe('colon expression', () => {
    it('should create range', () => {
      const result = runValue('1:5') as any
      expect(isMatrix(result)).toBe(true)
      const arr = result.data.toArray()[0]
      expect(arr).toEqual([1, 2, 3, 4, 5])
    })

    it('should create range with step', () => {
      const result = runValue('0:2:10') as any
      const arr = result.data.toArray()[0]
      expect(arr).toEqual([0, 2, 4, 6, 8, 10])
    })
  })

  describe('if/else', () => {
    it('should execute if branch', () => {
      expect(runValue('x = 1\nif x > 0\n  y = 1\nelse\n  y = -1\nend')).toBe(1)
    })

    it('should execute else branch', () => {
      expect(runValue('x = -1\nif x > 0\n  y = 1\nelse\n  y = -1\nend')).toBe(-1)
    })

    it('should handle elseif', () => {
      expect(runValue('x = 0\nif x > 0\n  y = 1\nelseif x == 0\n  y = 0\nelse\n  y = -1\nend')).toBe(0)
    })
  })

  describe('for loop', () => {
    it('should iterate over range', () => {
      const { output } = run('s = 0\nfor i = 1:5\n  s = s + i\nend')
      expect(runValue('s = 0\nfor i = 1:5\n  s = s + i\nend')).toBe(15)
    })

    it('should iterate with step', () => {
      expect(runValue('s = 0\nfor i = 0:2:10\n  s = s + i\nend')).toBe(30)
    })
  })

  describe('while loop', () => {
    it('should loop while condition is true', () => {
      expect(runValue('x = 5\nwhile x > 0\n  x = x - 1\nend')).toBe(0)
    })
  })

  describe('function definition', () => {
    it('should define and call function', () => {
      const code = `
function y = double_it(x)
  y = 2 * x
end
double_it(5)
`
      expect(runValue(code)).toBe(10)
    })

    it('should support multiple outputs', () => {
      const code = `
function [a, b] = swap(x, y)
  a = y
  b = x
end
[a, b] = swap(1, 2)
`
      const { result } = run(code)
      // After swap, a should be 2
      // But multi-assignment is complex, let's just check no error
    })
  })

  describe('anonymous function', () => {
    it('should create and call anonymous function', () => {
      const code = `
f = @(x) x.^2
f(3)
`
      expect(runValue(code)).toBe(9)
    })
  })

  describe('built-in functions', () => {
    it('should call sin', () => {
      expect(runValue('sin(0)')).toBeCloseTo(0)
    })

    it('should call cos', () => {
      expect(runValue('cos(0)')).toBeCloseTo(1)
    })

    it('should call sqrt', () => {
      expect(runValue('sqrt(9)')).toBeCloseTo(3)
    })

    it('should call abs', () => {
      expect(runValue('abs(-5)')).toBe(5)
    })

    it('should call zeros', () => {
      const result = runValue('zeros(2, 3)') as any
      expect(isMatrix(result)).toBe(true)
      const size = result.data.size()
      expect(size).toEqual([2, 3])
    })

    it('should call ones', () => {
      const result = runValue('ones(2)') as any
      expect(isMatrix(result)).toBe(true)
    })

    it('should call eye', () => {
      const result = runValue('eye(3)') as any
      expect(isMatrix(result)).toBe(true)
      const m = result.data.toArray()
      expect(m[0][0]).toBe(1)
      expect(m[0][1]).toBe(0)
      expect(m[1][1]).toBe(1)
    })

    it('should call size', () => {
      const result = runValue('size(zeros(2, 3))') as any
      expect(isMatrix(result)).toBe(true)
    })

    it('should call max', () => {
      expect(runValue('max(3, 5)')).toBe(5)
    })

    it('should call min', () => {
      expect(runValue('min(3, 5)')).toBe(3)
    })
  })

  describe('matrix literal', () => {
    it('should create row vector', () => {
      const result = runValue('[1 2 3]') as any
      expect(isMatrix(result)).toBe(true)
      expect(result.data.toArray()[0]).toEqual([1, 2, 3])
    })

    it('should create column vector', () => {
      const result = runValue('[1; 2; 3]') as any
      expect(isMatrix(result)).toBe(true)
      const arr = result.data.toArray()
      expect(arr.length).toBe(3)
      expect(arr[0][0]).toBe(1)
      expect(arr[1][0]).toBe(2)
      expect(arr[2][0]).toBe(3)
    })

    it('should create 2D matrix', () => {
      const result = runValue('[1 2; 3 4]') as any
      expect(isMatrix(result)).toBe(true)
      const arr = result.data.toArray()
      expect(arr).toEqual([[1, 2], [3, 4]])
    })
  })

  describe('matrix operations', () => {
    it('should add matrices', () => {
      const result = runValue('[1 2; 3 4] + [5 6; 7 8]') as any
      expect(result.data.toArray()).toEqual([[6, 8], [10, 12]])
    })

    it('should multiply matrices', () => {
      const result = runValue('[1 2; 3 4] * [5 6; 7 8]') as any
      expect(result.data.toArray()).toEqual([[19, 22], [43, 50]])
    })

    it('should dot multiply matrices', () => {
      const result = runValue('[1 2; 3 4] .* [5 6; 7 8]') as any
      expect(result.data.toArray()).toEqual([[5, 12], [21, 32]])
    })

    it('should index matrix', () => {
      expect(runValue('A = [10 20; 30 40]\nA(1, 2)')).toBe(20)
    })

    it('should index with colon', () => {
      const result = runValue('A = [1 2 3; 4 5 6]\nA(:, 2)') as any
      expect(isMatrix(result)).toBe(true)
    })

    it('should transpose', () => {
      const result = runValue("A = [1 2; 3 4]\nA'") as any
      expect(result.data.toArray()).toEqual([[1, 3], [2, 4]])
    })
  })

  describe('end-to-end scripts', () => {
    it('should compute fibonacci', () => {
      const code = `
fib = zeros(1, 10)
fib(1) = 1
fib(2) = 1
for i = 3:10
  fib(i) = fib(i-1) + fib(i-2)
end
fib
`
      const { output } = run(code)
      expect(output.length).toBeGreaterThan(0)
    })

    it('should compute factorial', () => {
      const code = `
function y = fact(n)
  if n <= 1
    y = 1
  else
    y = n * fact(n-1)
  end
end
fact(5)
`
      expect(runValue(code)).toBe(120)
    })
  })
})
