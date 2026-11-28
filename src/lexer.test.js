// Run with:  node lexer.test.js
const assert = require('assert');
const { tokenize, LexerError, TokenType: T } = require('./lexer');

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ok -', name); };

// Replace this with the handout's sample policy once you paste it in.
const SAMPLE = `policy "Library Access" {
  allow user student to action borrow on resource book
    if age >= 18 and expires before 2027-12-31;  # comment
  deny role guest from action delete;
}`;

test('tokenizes the sample policy', () => {
  const toks = tokenize(SAMPLE);
  assert.strictEqual(toks[0].type, T.KEYWORD);
  assert.strictEqual(toks[1].type, T.STRING);
  assert.strictEqual(toks[1].value, 'Library Access');
  assert.ok(toks.some(t => t.type === T.DATE && t.value === '2027-12-31'));
  assert.ok(toks.some(t => t.type === T.NUMBER && t.value === '18'));
  assert.ok(toks.some(t => t.type === T.OPERATOR && t.value === '>='));
  assert.strictEqual(toks[toks.length - 1].type, T.EOF);
});

test('every token stores type, value, line, column', () => {
  for (const t of tokenize(SAMPLE)) {
    assert.ok('type' in t && 'value' in t);
    assert.ok(Number.isInteger(t.line) && t.line >= 1);
    assert.ok(Number.isInteger(t.column) && t.column >= 1);
  }
});

test('line and column are exact', () => {
  const toks = tokenize('allow\n  bob');
  assert.deepStrictEqual([toks[0].line, toks[0].column], [1, 1]);
  assert.deepStrictEqual([toks[1].line, toks[1].column], [2, 3]);
});

test('keywords vs names vs numbers vs dates', () => {
  const [a, b, c, d] = tokenize('allow alice 42 2026-11-28');
  assert.deepStrictEqual([a.type, b.type, c.type, d.type],
    [T.KEYWORD, T.IDENTIFIER, T.NUMBER, T.DATE]);
});

test('unknown character raises clear error', () => {
  assert.throws(() => tokenize('allow @bob'),
    e => e instanceof LexerError && e.line === 1 && e.column === 7 && /Unknown character '@'/.test(e.message));
});

test('unterminated string raises clear error', () => {
  assert.throws(() => tokenize('policy "oops\nnext'),
    e => e instanceof LexerError && e.line === 1 && e.column === 8 && /Unterminated string/.test(e.message));
});

test('invalid date raises error', () => {
  assert.throws(() => tokenize('2026-13-40'), LexerError);
});

console.log(`\n${passed} tests passed`);
