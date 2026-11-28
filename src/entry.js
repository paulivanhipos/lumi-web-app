/**
 * LUMI Entry types (Task L-16 / 2.03)
 * Entry (base) -> DiaryEntry, LetterEntry
 * describe(), summarize() and checkReadability() work on ANY entry type
 * through polymorphism: callers never check the type.
 */

function toDate(value, label) {
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) throw new TypeError(`${label} must be a valid date`);
  return d;
}

function formatDate(d) { return d.toISOString().slice(0, 10); }

class Entry {
  constructor({ date, text, tags = [] }) {
    if (new.target === Entry)
      throw new TypeError('Entry is abstract: use DiaryEntry or LetterEntry');
    if (typeof text !== 'string' || text.trim() === '')
      throw new TypeError('text must be a non-empty string');
    this.date = toDate(date, 'date');
    this.text = text;
    this.tags = [...tags];
  }

  // Subclasses override this
  get kind() { return 'Entry'; }

  describe() {
    return `${this.kind} from ${formatDate(this.date)}` +
      (this.tags.length ? ` [tags: ${this.tags.join(', ')}]` : '');
  }

  summarize(maxLength = 60) {
    const flat = this.text.replace(/\s+/g, ' ').trim();
    return flat.length <= maxLength ? flat : flat.slice(0, maxLength - 3).trimEnd() + '...';
  }

  // Simple Flesch Reading Ease score (higher = easier to read)
  readabilityScore() {
    const words = this.text.match(/[A-Za-z']+/g) || [];
    const sentences = (this.text.match(/[.!?]+/g) || []).length || 1;
    if (words.length === 0) return 0;
    const syllables = words.reduce((n, w) => n + countSyllables(w), 0);
    const score = 206.835 - 1.015 * (words.length / sentences) - 84.6 * (syllables / words.length);
    return Math.round(Math.max(0, Math.min(100, score)));
  }

  checkReadability() {
    const score = this.readabilityScore();
    const level = score >= 70 ? 'Easy' : score >= 50 ? 'Moderate' : 'Hard';
    return { score, level };
  }
}

function countSyllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length <= 3) return 1;
  const groups = w.replace(/e$/, '').match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

class DiaryEntry extends Entry {
  constructor({ date, text, tags = [], mood = 'neutral' }) {
    super({ date, text, tags });
    this.mood = mood;
  }
  get kind() { return 'Diary entry'; }
  describe() { return `${super.describe()} (mood: ${this.mood})`; }
}

class LetterEntry extends Entry {
  constructor({ date, text, tags = [], releaseDate, recipient }) {
    super({ date, text, tags });
    if (typeof recipient !== 'string' || recipient.trim() === '')
      throw new TypeError('recipient must be a non-empty string');
    this.releaseDate = toDate(releaseDate, 'releaseDate');
    this.recipient = recipient;
  }
  get kind() { return 'Letter of wishes'; }
  isReleased(now = new Date()) { return now >= this.releaseDate; }
  describe() {
    return `${super.describe()} (to ${this.recipient}, release ${formatDate(this.releaseDate)})`;
  }
  summarize(maxLength = 60) {
    return `To ${this.recipient}: ${super.summarize(maxLength)}`;
  }
}

if (typeof module !== 'undefined') {
  module.exports = { Entry, DiaryEntry, LetterEntry };
}
