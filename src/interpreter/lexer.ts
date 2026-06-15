// MATLAB Lexer - Tokenizer

export enum TokenType {
  // Literals
  NUMBER = 'NUMBER',
  STRING = 'STRING',
  TRUE = 'TRUE',
  FALSE = 'FALSE',

  // Identifier
  IDENTIFIER = 'IDENTIFIER',

  // Operators
  PLUS = '+',
  MINUS = '-',
  STAR = '*',
  SLASH = '/',
  BACKSLASH = '\\',
  CARET = '^',
  DOT_STAR = '.*',
  DOT_SLASH = './',
  DOT_BACKSLASH = '.\\',
  DOT_CARET = '.^',
  DOT_TRANSPOSE = ".'",
  TRANSPOSE = "'",

  // Comparison
  EQ = '==',
  NEQ = '~=',
  LT = '<',
  GT = '>',
  LE = '<=',
  GE = '>=',

  // Logical
  AND = '&',
  OR = '|',
  SHORT_AND = '&&',
  SHORT_OR = '||',
  NOT = '~',

  // Assignment
  ASSIGN = '=',

  // Delimiters
  LPAREN = '(',
  RPAREN = ')',
  LBRACE = '{',
  RBRACE = '}',
  LBRACKET = '[',
  RBRACKET = ']',
  COMMA = ',',
  SEMICOLON = ';',
  COLON = ':',
  DOT = '.',
  AT = '@',

  // Keywords
  IF = 'if',
  ELSEIF = 'elseif',
  ELSE = 'else',
  END = 'end',
  FOR = 'for',
  WHILE = 'while',
  SWITCH = 'switch',
  CASE = 'case',
  OTHERWISE = 'otherwise',
  TRY = 'try',
  CATCH = 'catch',
  FUNCTION = 'function',
  RETURN = 'return',
  BREAK = 'break',
  CONTINUE = 'continue',

  // Special
  NEWLINE = 'NEWLINE',
  EOF = 'EOF',
}

export interface Token {
  type: TokenType
  value: string
  line: number
  column: number
}

const KEYWORDS: Record<string, TokenType> = {
  if: TokenType.IF,
  elseif: TokenType.ELSEIF,
  else: TokenType.ELSE,
  end: TokenType.END,
  for: TokenType.FOR,
  while: TokenType.WHILE,
  switch: TokenType.SWITCH,
  case: TokenType.CASE,
  otherwise: TokenType.OTHERWISE,
  try: TokenType.TRY,
  catch: TokenType.CATCH,
  function: TokenType.FUNCTION,
  return: TokenType.RETURN,
  break: TokenType.BREAK,
  continue: TokenType.CONTINUE,
  true: TokenType.TRUE,
  false: TokenType.FALSE,
}

export class Lexer {
  private source: string
  private pos: number = 0
  private line: number = 1
  private column: number = 1
  private tokens: Token[] = []

  constructor(source: string) {
    this.source = source
  }

  tokenize(): Token[] {
    this.tokens = []
    this.pos = 0
    this.line = 1
    this.column = 1

    while (this.pos < this.source.length) {
      this.skipWhitespace()

      if (this.pos >= this.source.length) break

      const ch = this.source[this.pos]

      // Newlines
      if (ch === '\n') {
        this.tokens.push(this.makeToken(TokenType.NEWLINE, '\n'))
        this.pos++
        this.line++
        this.column = 1
        continue
      }

      // Comments: %{ ... %} (block) or % (line)
      if (ch === '%') {
        if (this.peek() === '{') {
          this.skipBlockComment()
        } else {
          this.skipLineComment()
        }
        continue
      }

      // Numbers
      if (this.isDigit(ch) || (ch === '.' && this.pos + 1 < this.source.length && this.isDigit(this.source[this.pos + 1]))) {
        this.readNumber()
        continue
      }

      // Strings: double quotes
      if (ch === '"') {
        this.readString('"')
        continue
      }

      // Strings: single quotes (MATLAB char arrays)
      if (ch === "'") {
        // Check if this is a transpose operator
        // It's a transpose if preceded by: identifier, number, ')', ']', '}', or another transpose
        if (this.isTransposeContext()) {
          this.readTranspose()
        } else {
          this.readString("'")
        }
        continue
      }

      // Identifiers and keywords
      if (this.isLetter(ch) || ch === '_') {
        this.readIdentifier()
        continue
      }

      // Multi-character operators (must check before single-char)
      if (this.tryReadMultiCharOperator()) continue

      // Single-character tokens
      const singleCharTokens: Record<string, TokenType> = {
        '+': TokenType.PLUS,
        '-': TokenType.MINUS,
        '*': TokenType.STAR,
        '/': TokenType.SLASH,
        '\\': TokenType.BACKSLASH,
        '^': TokenType.CARET,
        '(': TokenType.LPAREN,
        ')': TokenType.RPAREN,
        '{': TokenType.LBRACE,
        '}': TokenType.RBRACE,
        '[': TokenType.LBRACKET,
        ']': TokenType.RBRACKET,
        ',': TokenType.COMMA,
        ';': TokenType.SEMICOLON,
        ':': TokenType.COLON,
        '.': TokenType.DOT,
        '@': TokenType.AT,
        '&': TokenType.AND,
        '|': TokenType.OR,
        '~': TokenType.NOT,
        '=': TokenType.ASSIGN,
        '<': TokenType.LT,
        '>': TokenType.GT,
      }

      if (ch in singleCharTokens) {
        this.tokens.push(this.makeToken(singleCharTokens[ch], ch))
        this.advance()
        continue
      }

      // Unknown character - skip
      this.advance()
    }

    this.tokens.push(this.makeToken(TokenType.EOF, ''))
    return this.tokens
  }

  private advance(): string {
    const ch = this.source[this.pos]
    this.pos++
    this.column++
    return ch
  }

  private peek(offset: number = 1): string {
    const idx = this.pos + offset
    return idx < this.source.length ? this.source[idx] : ''
  }

  private makeToken(type: TokenType, value: string): Token {
    return { type, value, line: this.line, column: this.column }
  }

  private skipWhitespace(): void {
    while (this.pos < this.source.length) {
      const ch = this.source[this.pos]
      if (ch === ' ' || ch === '\t' || ch === '\r') {
        this.advance()
      } else {
        break
      }
    }
  }

  private skipLineComment(): void {
    while (this.pos < this.source.length && this.source[this.pos] !== '\n') {
      this.advance()
    }
  }

  private skipBlockComment(): void {
    this.advance() // %
    this.advance() // {
    while (this.pos < this.source.length - 1) {
      if (this.source[this.pos] === '%' && this.source[this.pos + 1] === '}') {
        this.advance() // %
        this.advance() // }
        return
      }
      if (this.source[this.pos] === '\n') {
        this.line++
        this.column = 0
      }
      this.advance()
    }
  }

  private isDigit(ch: string): boolean {
    return ch >= '0' && ch <= '9'
  }

  private isLetter(ch: string): boolean {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')
  }

  private isAlphaNumeric(ch: string): boolean {
    return this.isLetter(ch) || this.isDigit(ch) || ch === '_'
  }

  private readNumber(): void {
    const startCol = this.column
    let numStr = ''

    // Hex: 0x...
    if (this.source[this.pos] === '0' && (this.peek() === 'x' || this.peek() === 'X')) {
      numStr += this.advance() // 0
      numStr += this.advance() // x
      while (this.pos < this.source.length && this.isHexDigit(this.source[this.pos])) {
        numStr += this.advance()
      }
      this.tokens.push({ type: TokenType.NUMBER, value: numStr, line: this.line, column: startCol })
      return
    }

    // Decimal part
    while (this.pos < this.source.length && this.isDigit(this.source[this.pos])) {
      numStr += this.advance()
    }

    // Fractional part
    if (this.pos < this.source.length && this.source[this.pos] === '.' &&
        (this.pos + 1 >= this.source.length || this.isDigit(this.source[this.pos + 1]) || !this.isLetter(this.source[this.pos + 1]))) {
      numStr += this.advance() // .
      while (this.pos < this.source.length && this.isDigit(this.source[this.pos])) {
        numStr += this.advance()
      }
    }

    // Exponent: e or E
    if (this.pos < this.source.length && (this.source[this.pos] === 'e' || this.source[this.pos] === 'E')) {
      numStr += this.advance()
      if (this.pos < this.source.length && (this.source[this.pos] === '+' || this.source[this.pos] === '-')) {
        numStr += this.advance()
      }
      while (this.pos < this.source.length && this.isDigit(this.source[this.pos])) {
        numStr += this.advance()
      }
    }

    // Complex suffix: i or j (but only if not followed by alphanumeric)
    if (this.pos < this.source.length &&
        (this.source[this.pos] === 'i' || this.source[this.pos] === 'j') &&
        (this.pos + 1 >= this.source.length || !this.isAlphaNumeric(this.source[this.pos + 1]))) {
      numStr += this.advance()
      this.tokens.push({ type: TokenType.NUMBER, value: numStr, line: this.line, column: startCol })
      return
    }

    // Standalone 'i' or 'j' as imaginary unit (e.g., 1i, 2j)
    this.tokens.push({ type: TokenType.NUMBER, value: numStr, line: this.line, column: startCol })
  }

  private isHexDigit(ch: string): boolean {
    return this.isDigit(ch) || (ch >= 'a' && ch <= 'f') || (ch >= 'A' && ch <= 'F')
  }

  private readString(quote: string): void {
    const startCol = this.column
    this.advance() // opening quote
    let str = ''

    while (this.pos < this.source.length) {
      const ch = this.source[this.pos]
      if (ch === quote) {
        // Check for escaped quote (doubled)
        if (this.peek() === quote) {
          str += this.advance()
          this.advance()
        } else {
          this.advance() // closing quote
          break
        }
      } else if (ch === '\\') {
        // Backslash escape: consume backslash and next char literally
        str += this.advance() // backslash
        if (this.pos < this.source.length) {
          str += this.advance() // escaped char (n, t, \, ', etc.)
        }
      } else if (ch === '\n') {
        break
      } else {
        str += this.advance()
      }
    }

    this.tokens.push({ type: TokenType.STRING, value: str, line: this.line, column: startCol })
  }

  private isTransposeContext(): boolean {
    // Look back at the last non-whitespace token
    const lastToken = this.getLastNonWhitespaceToken()
    if (!lastToken) return false

    const transposePredecessors = new Set([
      TokenType.IDENTIFIER,
      TokenType.NUMBER,
      TokenType.STRING,
      TokenType.RPAREN,
      TokenType.RBRACKET,
      TokenType.RBRACE,
      TokenType.TRANSPOSE,
      TokenType.DOT_TRANSPOSE,
    ])

    return transposePredecessors.has(lastToken.type)
  }

  private getLastNonWhitespaceToken(): Token | null {
    for (let i = this.tokens.length - 1; i >= 0; i--) {
      if (this.tokens[i].type !== TokenType.NEWLINE) {
        return this.tokens[i]
      }
    }
    return null
  }

  private readTranspose(): void {
    const startCol = this.column
    this.advance() // '
    this.tokens.push({ type: TokenType.TRANSPOSE, value: "'", line: this.line, column: startCol })
  }

  private readIdentifier(): void {
    const startCol = this.column
    let name = ''

    while (this.pos < this.source.length && this.isAlphaNumeric(this.source[this.pos])) {
      name += this.advance()
    }

    // Check if it's a keyword
    const type = KEYWORDS[name] || TokenType.IDENTIFIER
    this.tokens.push({ type, value: name, line: this.line, column: startCol })
  }

  private tryReadMultiCharOperator(): boolean {
    const startCol = this.column
    const remaining = this.source.slice(this.pos, this.pos + 3)

    // 3-char operators (none in MATLAB, but check for safety)

    // 2-char operators
    const twoChar = this.source.slice(this.pos, this.pos + 2)
    const twoCharOps: Record<string, TokenType> = {
      '.*': TokenType.DOT_STAR,
      './': TokenType.DOT_SLASH,
      '.\\': TokenType.DOT_BACKSLASH,
      '.^': TokenType.DOT_CARET,
      ".'": TokenType.DOT_TRANSPOSE,
      '==': TokenType.EQ,
      '~=': TokenType.NEQ,
      '<=': TokenType.LE,
      '>=': TokenType.GE,
      '&&': TokenType.SHORT_AND,
      '||': TokenType.SHORT_OR,
    }

    if (twoChar in twoCharOps) {
      this.tokens.push(this.makeToken(twoCharOps[twoChar], twoChar))
      this.advance()
      this.advance()
      return true
    }

    return false
  }
}

export function tokenize(source: string): Token[] {
  const lexer = new Lexer(source)
  return lexer.tokenize()
}
