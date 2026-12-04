/**
 * LUMI Policy Language Lexer  (Task L-24 / 2.11)
 * Turns policy text into tokens. Every token keeps its type, value,
 * line and column so later stages (parser, errors) can point to the exact place.
 *
 * Works in the browser (<script src="lexer.js">) and in Node (require).
 */

// ---- Token types -----------------------------------------------------------
const TokenType = Object.freeze({
  KEYWORD: 'KEYWORD',
  IDENTIFIER: 'IDENTIFIER',   // names
  STRING: 'STRING',
  NUMBER: 'NUMBER',
  DATE: 'DATE',               // YYYY-MM-DD
  OPERATOR: 'OPERATOR',       // == != <= >= < > =
  LBRACE: 'LBRACE', RBRACE: 'RBRACE',
  LPAREN: 'LPAREN', RPAREN: 'RPAREN',
  LBRACKET: 'LBRACKET', RBRACKET: 'RBRACKET',
  COMMA: 'COMMA', COLON: 'COLON', SEMICOLON: 'SEMICOLON', DOT: 'DOT',
  EOF: 'EOF',
});

// ---- Keywords: EDIT THIS LIST to match your draft grammar ------------------
const KEYWORDS = new Set([
  'policy', 'allow', 'deny', 'permit', 'if', 'when', 'unless', 'then',
  'and', 'or', 'not', 'in', 'on', 'for', 'from', 'to', 'before', 'after',
  'between', 'user', 'role', 'action', 'resource', 'true', 'false',
]);

const PUNCT = {
  '{': TokenType.LBRACE, '}': TokenType.RBRACE,
  '(': TokenType.LPAREN, ')': TokenType.RPAREN,
  '[': TokenType.LBRACKET, ']': TokenType.RBRACKET,
  ',': TokenType.COMMA, ':': TokenType.COLON,
  ';': TokenType.SEMICOLON, '.': TokenType.DOT,
};

// ---- Error with exact position --------------------------------------------
class LexerError extends Error {
  constructor(message, line, column) {
    super(`Lexer error at line ${line}, column ${column}: ${message}`);
    this.name = 'LexerError';
    this.line = line;
    this.column = column;
  }
}

class Token {
  constructor(type, value, line, column) {
    this.type = type;
    this.value = value;
    this.line = line;
    this.column = column;
  }
}

// ---- Lexer -----------------------------------------------------------------
class Lexer {
  constructor(source) {
    this.src = source;
    this.pos = 0;
    this.line = 1;
    this.col = 1;
  }

  peek(offset = 0) { return this.src[this.pos + offset]; }

  advance() {
    const ch = this.src[this.pos++];
    if (ch === '\n') { this.line++; this.col = 1; } else { this.col++; }
    return ch;
  }

  tokenize() {
    const tokens = [];
    let tok;
    while ((tok = this.nextToken()).type !== TokenType.EOF) tokens.push(tok);
    tokens.push(tok);
    return tokens;
  }

  skipWhitespaceAndComments() {
    while (this.pos < this.src.length) {
      const ch = this.peek();
      if (/\s/.test(ch)) { this.advance(); }
      else if (ch === '#' || (ch === '/' && this.peek(1) === '/')) {
        while (this.pos < this.src.length && this.peek() !== '\n') this.advance();
      } else if (ch === '/' && this.peek(1) === '*') {
        const sl = this.line, sc = this.col;
        this.advance(); this.advance();
        while (!(this.peek() === '*' && this.peek(1) === '/')) {
          if (this.pos >= this.src.length)
            throw new LexerError('Unterminated block comment', sl, sc);
          this.advance();
        }
        this.advance(); this.advance();
      } else break;
    }
  }

  nextToken() {
    this.skipWhitespaceAndComments();
    const line = this.line, col = this.col;
    if (this.pos >= this.src.length) return new Token(TokenType.EOF, '', line, col);

    const ch = this.peek();

    // Strings
    if (ch === '"' || ch === "'") return this.readString(ch, line, col);

    // Dates (YYYY-MM-DD) and numbers
    if (/[0-9]/.test(ch)) return this.readNumberOrDate(line, col);

    // Identifiers / keywords
    if (/[A-Za-z_]/.test(ch)) return this.readWord(line, col);

    // Operators
    if ('=!<>'.includes(ch)) {
      const two = ch + (this.peek(1) || '');
      if (['==', '!=', '<=', '>='].includes(two)) {
        this.advance(); this.advance();
        return new Token(TokenType.OPERATOR, two, line, col);
      }
      if (ch === '!') throw new LexerError("Unexpected character '!' (did you mean '!=')", line, col);
      this.advance();
      return new Token(TokenType.OPERATOR, ch, line, col);
    }

    // Punctuation
    if (PUNCT[ch]) { this.advance(); return new Token(PUNCT[ch], ch, line, col); }

    throw new LexerError(`Unknown character '${ch}'`, line, col);
  }

  readString(quote, line, col) {
    this.advance(); // opening quote
    let value = '';
    while (true) {
      if (this.pos >= this.src.length || this.peek() === '\n')
        throw new LexerError('Unterminated string', line, col);
      const c = this.advance();
      if (c === quote) break;
      if (c === '\\') {
        if (this.pos >= this.src.length)
          throw new LexerError('Unterminated string', line, col);
        const esc = this.advance();
        const map = { n: '\n', t: '\t', '"': '"', "'": "'", '\\': '\\' };
        if (!(esc in map))
          throw new LexerError(`Invalid escape sequence '\\${esc}'`, this.line, this.col - 2);
        value += map[esc];
      } else value += c;
    }
    return new Token(TokenType.STRING, value, line, col);
  }

  readNumberOrDate(line, col) {
    const rest = this.src.slice(this.pos, this.pos + 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(rest) && !/[\w]/.test(this.src[this.pos + 10] || '')) {
      const [, m, d] = rest.split('-').map(Number);
      if (m < 1 || m > 12 || d < 1 || d > 31)
        throw new LexerError(`Invalid date '${rest}'`, line, col);
      for (let i = 0; i < 10; i++) this.advance();
      return new Token(TokenType.DATE, rest, line, col);
    }
    let text = '';
    while (/[0-9]/.test(this.peek() || '')) text += this.advance();
    if (this.peek() === '.' && /[0-9]/.test(this.peek(1) || '')) {
      text += this.advance();
      while (/[0-9]/.test(this.peek() || '')) text += this.advance();
    }
    if (/[A-Za-z_]/.test(this.peek() || ''))
      throw new LexerError(`Invalid number or name starting with '${text}${this.peek()}'`, line, col);
    return new Token(TokenType.NUMBER, text, line, col);
  }

  readWord(line, col) {
    let text = '';
    while (/[A-Za-z0-9_\-]/.test(this.peek() || '')) text += this.advance();
    const type = KEYWORDS.has(text.toLowerCase()) ? TokenType.KEYWORD : TokenType.IDENTIFIER;
    return new Token(type, text, line, col);
  }
}

function tokenize(source) { return new Lexer(source).tokenize(); }

if (typeof module !== 'undefined') {
  module.exports = { Lexer, Token, TokenType, LexerError, KEYWORDS, tokenize };
}
