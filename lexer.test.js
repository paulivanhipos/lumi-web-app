// Run from the repository root with: node src/lexer.test.js
const assert = require('assert');
const { tokenize, LexerError, TokenType: T } = require('./lexer');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(` ok - ${name}`);
  } catch (error) {
    failed++;
    console.error(` not ok - ${name}`);
    console.error(`   ${error.message}`);
  }
}

const SAMPLE = `policy "Library Access" {
  allow user student to action borrow on resource book
  if age >= 18 and expires before 2027-12-31; # comment
  deny role guest from action delete;
}`;

test('tokenizes the sample policy and recognizes its main token types', () => {
  const tokens = tokenize(SAMPLE);
  assert.strictEqual(tokens[0].type, T.KEYWORD);
  assert.strictEqual(tokens[1].type, T.STRING);
  assert.strictEqual(tokens[1].value, 'Library Access');
  assert.ok(tokens.some(t => t.type === T.DATE && t.value === '2027-12-31'));
  assert.ok(tokens.some(t => t.type === T.NUMBER && t.value === '18'));
  assert.ok(tokens.some(t => t.type === T.OPERATOR && t.value === '>='));
  assert.strictEqual(tokens[tokens.length - 1].type, T.EOF);
});

test('every token includes type, value, line, and column', () => {
  for (const token of tokenize(SAMPLE)) {
    assert.ok('type' in token && 'value' in token);
    assert.ok(Number.isInteger(token.line) && token.line >= 1);
    assert.ok(Number.isInteger(token.column) && token.column >= 1);
  }
});

test('tracks token line and column positions', () => {
  const tokens = tokenize('allow\n bob');
  assert.deepStrictEqual([tokens[0].line, tokens[0].column], [1, 1]);
  assert.deepStrictEqual([tokens[1].line, tokens[1].column], [2, 2]);
});

test('distinguishes keywords, identifiers, numbers, and dates', () => {
  const [keyword, identifier, number, date] = tokenize('allow alice 42 2026-11-28');
  assert.deepStrictEqual(
    [keyword.type, identifier.type, number.type, date.type],
    [T.KEYWORD, T.IDENTIFIER, T.NUMBER, T.DATE]
  );
});

test('recognizes a decimal number', () => {
  const [number] = tokenize('12.50');
  assert.strictEqual(number.type, T.NUMBER);
  assert.strictEqual(number.value, '12.50');
});

test('recognizes a double-quoted string', () => {
  const [string] = tokenize('"hello Lumi"');
  assert.strictEqual(string.type, T.STRING);
  assert.strictEqual(string.value, 'hello Lumi');
});

test('recognizes a single-quoted string', () => {
  const [string] = tokenize("'hello Lumi'");
  assert.strictEqual(string.type, T.STRING);
  assert.strictEqual(string.value, 'hello Lumi');
});

test('handles supported escaped characters in strings', () => {
  const [string] = tokenize(String.raw`"line\nnext\tend"`);
  assert.strictEqual(string.type, T.STRING);
  assert.strictEqual(string.value, 'line\nnext\tend');
});

test('recognizes comparison operators', () => {
  const operators = tokenize('== != <= >= < > =').filter(t => t.type !== T.EOF);
  assert.deepStrictEqual(operators.map(t => t.value), ['==', '!=', '<=', '>=', '<', '>', '=']);
  assert.ok(operators.every(t => t.type === T.OPERATOR));
});

test('recognizes punctuation tokens', () => {
  const tokens = tokenize('{ } ( ) [ ] , : ; .').filter(t => t.type !== T.EOF);
  assert.deepStrictEqual(
    tokens.map(t => t.type),
    [T.LBRACE, T.RBRACE, T.LPAREN, T.RPAREN, T.LBRACKET, T.RBRACKET,
      T.COMMA, T.COLON, T.SEMICOLON, T.DOT]
  );
});

test('skips hash comments', () => {
  const tokens = tokenize('allow # this is a comment\ndeny');
  assert.deepStrictEqual(tokens.slice(0, 2).map(t => t.value), ['allow', 'deny']);
  assert.strictEqual(tokens.length, 3); // includes EOF
});

test('skips double-slash comments', () => {
  const tokens = tokenize('allow // comment text\ndeny');
  assert.deepStrictEqual(tokens.slice(0, 2).map(t => t.value), ['allow', 'deny']);
  assert.strictEqual(tokens.length, 3); // includes EOF
});

test('skips block comments, including multiline comments', () => {
  const tokens = tokenize('allow /* comment\ncontinues */ deny');
  assert.deepStrictEqual(tokens.slice(0, 2).map(t => t.value), ['allow', 'deny']);
  assert.strictEqual(tokens[1].line, 2);
});

test('handles blank lines and whitespace', () => {
  const tokens = tokenize('\n  \nallow\n\n deny  ');
  assert.deepStrictEqual(tokens.slice(0, 2).map(t => t.value), ['allow', 'deny']);
  assert.strictEqual(tokens[0].line, 3);
  assert.strictEqual(tokens[1].line, 5);
});

test('unknown symbols raise LexerError with their position', () => {
  assert.throws(
    () => tokenize('allow @bob'),
    error => error instanceof LexerError && error.line === 1 &&
      error.column === 7 && /Unknown character '@'/.test(error.message)
  );
});

test('unterminated double-quoted strings raise LexerError', () => {
  assert.throws(
    () => tokenize('policy "unfinished'),
    error => error instanceof LexerError && /Unterminated string/.test(error.message)
  );
});

test('unterminated single-quoted strings raise LexerError', () => {
  assert.throws(
    () => tokenize("'unfinished\nnext"),
    error => error instanceof LexerError && /Unterminated string/.test(error.message)
  );
});

test('invalid month in a date raises LexerError', () => {
  assert.throws(() => tokenize('2026-13-01'), LexerError);
});

test('unterminated block comments raise LexerError', () => {
  assert.throws(
    () => tokenize('allow /* unfinished comment'),
    error => error instanceof LexerError && /Unterminated block comment/.test(error.message)
  );
});

test('invalid string escape sequences raise LexerError', () => {
  assert.throws(
    () => tokenize(String.raw`"bad\qescape"`),
    error => error instanceof LexerError && /Invalid escape sequence/.test(error.message)
  );
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
