import { describe, it, expect } from 'vitest'
import { Lexer, TokenType, tokenize } from '../lexer'

function types(source: string): TokenType[] {
  return tokenize(source).map(t => t.type).filter(t => t !== TokenType.EOF)
}

function values(source: string): string[] {
  return tokenize(source).map(t => t.value).filter(v => v !== '')
}

describe('Lexer', () => {
  describe('numbers', () => {
    it('should tokenize integers', () => {
      expect(types('42')).toEqual([TokenType.NUMBER])
      expect(values('42')).toEqual(['42'])
    })

    it('should tokenize decimals', () => {
      expect(types('3.14')).toEqual([TokenType.NUMBER])
      expect(values('3.14')).toEqual(['3.14'])
    })

    it('should tokenize scientific notation', () => {
      expect(types('1.5e-3')).toEqual([TokenType.NUMBER])
      expect(values('1.5e-3')).toEqual(['1.5e-3'])
    })

    it('should tokenize complex numbers', () => {
      expect(types('3i')).toEqual([TokenType.NUMBER])
      expect(values('3i')).toEqual(['3i'])
    })

    it('should tokenize standalone imaginary i', () => {
      const tokens = tokenize('1i')
      expect(tokens[0].value).toBe('1i')
    })

    it('should tokenize hex numbers', () => {
      expect(types('0xFF')).toEqual([TokenType.NUMBER])
      expect(values('0xFF')).toEqual(['0xFF'])
    })
  })

  describe('operators', () => {
    it('should tokenize basic arithmetic', () => {
      expect(types('1 + 2')).toEqual([
        TokenType.NUMBER, TokenType.PLUS, TokenType.NUMBER
      ])
    })

    it('should tokenize dot operators', () => {
      expect(types('.* ./ .\\ .^')).toEqual([
        TokenType.DOT_STAR, TokenType.DOT_SLASH, TokenType.DOT_BACKSLASH, TokenType.DOT_CARET
      ])
    })

    it('should tokenize comparison operators', () => {
      expect(types('== ~= < > <= >=')).toEqual([
        TokenType.EQ, TokenType.NEQ, TokenType.LT, TokenType.GT, TokenType.LE, TokenType.GE
      ])
    })

    it('should tokenize logical operators', () => {
      expect(types('& | && || ~')).toEqual([
        TokenType.AND, TokenType.OR, TokenType.SHORT_AND, TokenType.SHORT_OR, TokenType.NOT
      ])
    })

    it('should not confuse .* with . followed by *', () => {
      const tokens = tokenize('.*')
      expect(tokens[0].type).toBe(TokenType.DOT_STAR)
    })
  })

  describe('strings', () => {
    it('should tokenize single-quoted strings', () => {
      const tokens = tokenize("'hello'")
      expect(tokens[0].type).toBe(TokenType.STRING)
      expect(tokens[0].value).toBe('hello')
    })

    it('should tokenize double-quoted strings', () => {
      const tokens = tokenize('"world"')
      expect(tokens[0].type).toBe(TokenType.STRING)
      expect(tokens[0].value).toBe('world')
    })

    it('should handle escaped quotes', () => {
      const tokens = tokenize("'it''s'")
      expect(tokens[0].value).toBe("it's")
    })
  })

  describe('transpose vs string', () => {
    it('should treat quote after identifier as transpose', () => {
      const tokens = tokenize("A'")
      const types = tokens.map(t => t.type).filter(t => t !== TokenType.EOF)
      expect(types).toEqual([TokenType.IDENTIFIER, TokenType.TRANSPOSE])
    })

    it('should treat quote after number as transpose', () => {
      const tokens = tokenize("1'")
      const types = tokens.map(t => t.type).filter(t => t !== TokenType.EOF)
      expect(types).toEqual([TokenType.NUMBER, TokenType.TRANSPOSE])
    })

    it('should treat quote after paren as transpose', () => {
      const tokens = tokenize("(x)'")
      const types = tokens.map(t => t.type).filter(t => t !== TokenType.EOF)
      expect(types).toEqual([
        TokenType.LPAREN, TokenType.IDENTIFIER, TokenType.RPAREN, TokenType.TRANSPOSE
      ])
    })

    it('should treat leading quote as string start', () => {
      const tokens = tokenize("'hello'")
      expect(tokens[0].type).toBe(TokenType.STRING)
    })
  })

  describe('identifiers and keywords', () => {
    it('should tokenize identifiers', () => {
      expect(types('myVar_2')).toEqual([TokenType.IDENTIFIER])
    })

    it('should tokenize keywords', () => {
      expect(types('if else end for while function')).toEqual([
        TokenType.IF, TokenType.ELSE, TokenType.END,
        TokenType.FOR, TokenType.WHILE, TokenType.FUNCTION
      ])
    })

    it('should distinguish keywords from identifiers', () => {
      const tokens = tokenize('ifdef')
      expect(tokens[0].type).toBe(TokenType.IDENTIFIER)
      expect(tokens[0].value).toBe('ifdef')
    })
  })

  describe('delimiters', () => {
    it('should tokenize brackets and parens', () => {
      expect(types('(){}[]')).toEqual([
        TokenType.LPAREN, TokenType.RPAREN,
        TokenType.LBRACE, TokenType.RBRACE,
        TokenType.LBRACKET, TokenType.RBRACKET
      ])
    })

    it('should tokenize comma, semicolon, colon', () => {
      expect(types(',;:')).toEqual([
        TokenType.COMMA, TokenType.SEMICOLON, TokenType.COLON
      ])
    })
  })

  describe('newlines', () => {
    it('should tokenize newlines', () => {
      const tokens = tokenize('a\nb')
      expect(tokens.map(t => t.type)).toEqual([
        TokenType.IDENTIFIER, TokenType.NEWLINE, TokenType.IDENTIFIER, TokenType.EOF
      ])
    })

    it('should not produce newline for \\r\\n', () => {
      const tokens = tokenize('a\r\nb')
      const types = tokens.map(t => t.type)
      expect(types.filter(t => t === TokenType.NEWLINE)).toHaveLength(1)
    })
  })

  describe('comments', () => {
    it('should skip line comments', () => {
      const tokens = tokenize('x = 1 % comment\ny = 2')
      const types = tokens.map(t => t.type).filter(t => t !== TokenType.EOF)
      expect(types).not.toContain(TokenType.STRING)
      // After filtering EOF and NEWLINE: x, =, 1, y, =, 2
      expect(types.filter(t => t !== TokenType.NEWLINE)).toHaveLength(6)
    })
  })

  describe('line and column tracking', () => {
    it('should track line numbers', () => {
      const tokens = tokenize('a\nb\nc')
      const lines = tokens.filter(t => t.type === TokenType.IDENTIFIER).map(t => t.line)
      expect(lines).toEqual([1, 2, 3])
    })

    it('should track column numbers', () => {
      const tokens = tokenize('  x')
      expect(tokens[0].column).toBe(3)
    })
  })

  describe('complex expressions', () => {
    it('should tokenize matrix literal', () => {
      const tokens = tokenize('[1 2; 3 4]')
      const types = tokens.map(t => t.type).filter(t => t !== TokenType.EOF)
      expect(types).toEqual([
        TokenType.LBRACKET,
        TokenType.NUMBER, TokenType.NUMBER, TokenType.SEMICOLON,
        TokenType.NUMBER, TokenType.NUMBER,
        TokenType.RBRACKET
      ])
    })

    it('should tokenize function call', () => {
      const tokens = tokenize('sin(x)')
      const types = tokens.map(t => t.type).filter(t => t !== TokenType.EOF)
      expect(types).toEqual([
        TokenType.IDENTIFIER, TokenType.LPAREN, TokenType.IDENTIFIER, TokenType.RPAREN
      ])
    })

    it('should tokenize colon expression', () => {
      const tokens = tokenize('1:2:10')
      const types = tokens.map(t => t.type).filter(t => t !== TokenType.EOF)
      expect(types).toEqual([
        TokenType.NUMBER, TokenType.COLON, TokenType.NUMBER, TokenType.COLON, TokenType.NUMBER
      ])
    })

    it('should tokenize assignment', () => {
      const tokens = tokenize('x = 1 + 2')
      const types = tokens.map(t => t.type).filter(t => t !== TokenType.EOF)
      expect(types).toEqual([
        TokenType.IDENTIFIER, TokenType.ASSIGN,
        TokenType.NUMBER, TokenType.PLUS, TokenType.NUMBER
      ])
    })
  })
})
