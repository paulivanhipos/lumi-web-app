// Run with:  node entry.test.js
const assert = require('assert');
const { Entry, DiaryEntry, LetterEntry } = require('./entry');

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('  ok -', name); };

const diary = new DiaryEntry({
  date: '2026-11-28', text: 'Today was a good day. I finished my work.',
  tags: ['daily', 'work'], mood: 'happy',
});
const letter = new LetterEntry({
  date: '2026-11-28', text: 'Dear Mia, I hope you remember how proud I am of you. Be kind and be brave.',
  tags: ['family'], releaseDate: '2030-01-01', recipient: 'Mia',
});

test('base Entry and two subclasses exist', () => {
  assert.ok(diary instanceof Entry);
  assert.ok(letter instanceof Entry);
  assert.throws(() => new Entry({ date: '2026-01-01', text: 'x' }), TypeError);
});

test('letter stores release date and recipient', () => {
  assert.strictEqual(letter.recipient, 'Mia');
  assert.strictEqual(letter.releaseDate.toISOString().slice(0, 10), '2030-01-01');
  assert.strictEqual(letter.isReleased(new Date('2026-12-01')), false);
  assert.strictEqual(letter.isReleased(new Date('2030-01-02')), true);
});

test('common methods work on any entry without checking type', () => {
  for (const e of [diary, letter]) {          // no instanceof checks here
    assert.strictEqual(typeof e.describe(), 'string');
    assert.strictEqual(typeof e.summarize(), 'string');
    const r = e.checkReadability();
    assert.ok(r.score >= 0 && r.score <= 100);
    assert.ok(['Easy', 'Moderate', 'Hard'].includes(r.level));
  }
  assert.notStrictEqual(diary.describe(), letter.describe()); // behaves differently
  assert.ok(letter.describe().includes('Mia'));
  assert.ok(diary.describe().includes('happy'));
});

test('entries store date, text and tags', () => {
  assert.ok(diary.date instanceof Date);
  assert.strictEqual(diary.text, 'Today was a good day. I finished my work.');
  assert.deepStrictEqual(diary.tags, ['daily', 'work']);
});

test('summarize shortens long text', () => {
  const long = new DiaryEntry({ date: '2026-11-28', text: 'word '.repeat(50) });
  assert.ok(long.summarize(30).length <= 30);
  assert.ok(long.summarize(30).endsWith('...'));
});

test('invalid input raises errors', () => {
  assert.throws(() => new DiaryEntry({ date: 'nope', text: 'hi' }), TypeError);
  assert.throws(() => new DiaryEntry({ date: '2026-01-01', text: '  ' }), TypeError);
  assert.throws(() => new LetterEntry({ date: '2026-01-01', text: 'hi', releaseDate: '2030-01-01' }), TypeError);
});

console.log(`\n${passed} tests passed`);
