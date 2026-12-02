// CHAINWORD's rules: the last-letter chain, the clock, the combo and the score.
// One word leads to the next: every word must start with the last letter of
// the word before it. Tiles are spent when a word lands and fresh letters
// rain in, so the board never runs dry.
import { buildBoard, findHint, findWordPath, LETTER_POINTS, neighbours } from './board.js';
import { isWord } from './words.js';
import { dailySeed, mulberry32, randInt } from './random.js';

export const START_TIME = 90;
export const TIME_BONUS = 4;
export const TIME_MAX = 99;
export const HINT_COST_SECONDS = 5;
export const MISS_COST_SECONDS = 3;
export const SHUFFLE_COST_POINTS = 5;
export const FEVER_STREAK = 3;
export const FEVER_MAX = 5;

/** Score multiplier for a word of `length` letters. Longer words pay more. */
export function lengthBonus(length) {
  if (length <= 3) return 1;
  if (length === 4) return 1.2;
  if (length === 5) return 1.5;
  if (length === 6) return 1.8;
  if (length === 7) return 2.2;
  return 2.5;
}

/** Combo multiplier for a streak of `streak` valid words in a row. */
export function comboBonus(streak) {
  if (streak >= FEVER_MAX) return 3;
  if (streak >= FEVER_STREAK) return 2;
  return 1;
}

export class ChainGame {
  constructor() {
    this.reset();
  }

  reset() {
    this.mode = 'daily';
    this.seed = dailySeed();
    this.letters = [];
    this.golden = new Set();
    this.chainWords = [];
    this.selected = [];
    this.found = [];
    this.score = 0;
    this.chain = 0;
    this.bestChain = 0;
    this.streak = 0;
    this.timeLeft = START_TIME;
    this.over = false;
    this.started = false;
    this.lastWord = null;
    this.lastPoints = 0;
    this.message = '';
    this.messageKind = '';
    this.hintsUsed = 0;
    this.shufflesUsed = 0;
    this.requiredStart = null;
  }

  /** Start a round on a fresh board: 'daily' uses today's seed, 'random' a new one. */
  start(mode = 'daily', seed = null) {
    this.reset();
    this.mode = mode;
    this.seed = seed ?? (mode === 'daily' ? dailySeed() : (Date.now() % 2147483647));
    const { letters, chain } = buildBoard(this.seed);
    this.letters = letters;
    this.chainWords = chain;
    this.started = true;
    this.message = `First word: any word, ${this.letters.length} tiles to play with.`;
    this.messageKind = 'info';
  }

  /** The letter the next word must start with, or null before the first word. */
  get required() {
    if (this.found.length === 0) return null;
    return this.found[this.found.length - 1].word.slice(-1);
  }

  currentWord() {
    return this.selected.map((cell) => this.letters[cell]).join('');
  }

  /** Can cell `index` be added to the selection (next to the last tile)? */
  canSelect(index) {
    if (!this.started || this.over) return false;
    if (this.selected.includes(index)) return false;
    if (this.selected.length === 0) return true;
    return neighbours(this.selected[this.selected.length - 1]).includes(index);
  }

  /** Tap a tile: select it, or step back to it when it is already selected. */
  select(index) {
    if (!this.started || this.over) return false;
    const at = this.selected.indexOf(index);
    if (at !== -1) {
      this.selected = this.selected.slice(0, at + 1);
      return true;
    }
    if (!this.canSelect(index)) return false;
    this.selected.push(index);
    return true;
  }

  /** Type a letter: take the first matching tile next to the last selected. */
  typeLetter(letter) {
    if (!this.started || this.over) return false;
    const want = letter.toLowerCase();
    const last = this.selected.length === 0 ? null : this.selected[this.selected.length - 1];
    const pool = last === null
      ? this.letters.map((_, i) => i)
      : neighbours(last);
    const free = pool.filter((i) => this.letters[i] === want && !this.selected.includes(i));
    if (free.length === 0) return false;
    this.selected.push(free[0]);
    return true;
  }

  clearSelection() {
    this.selected = [];
  }

  /** Score a word from its tiles, before the combo multiplier. */
  wordBasePoints(word, cells) {
    const tiles = cells.reduce(
      (sum, cell) => sum + LETTER_POINTS[this.letters[cell]] * (this.golden.has(cell) ? 2 : 1),
      0,
    );
    return Math.round(tiles * lengthBonus(word.length));
  }

  /** Submit the selected tiles as a word. Returns { ok, reason, points }. */
  submit() {
    if (!this.started || this.over) return { ok: false, reason: 'not-playing' };
    const word = this.currentWord();
    if (word.length < 3) {
      this.miss('Too short — words need 3 letters or more.');
      return { ok: false, reason: 'short' };
    }
    const need = this.required;
    if (need && word[0] !== need) {
      this.miss(`The chain needs a word starting with “${need.toUpperCase()}”.`);
      return { ok: false, reason: 'chain' };
    }
    if (!isWord(word)) {
      this.miss(`“${word.toUpperCase()}” is not in the word list. Try another.`);
      return { ok: false, reason: 'not-a-word' };
    }
    if (this.found.some((entry) => entry.word === word)) {
      this.miss(`You already played “${word.toUpperCase()}”.`);
      return { ok: false, reason: 'repeat' };
    }
    const cells = this.selected.slice();
    const points = this.wordBasePoints(word, cells) * comboBonus(this.streak + 1);
    this.score += points;
    this.streak += 1;
    this.chain += 1;
    this.bestChain = Math.max(this.bestChain, this.chain);
    this.found.push({ word, points, cells });
    this.lastWord = word;
    this.lastPoints = points;
    this.timeLeft = Math.min(TIME_MAX, this.timeLeft + TIME_BONUS);
    const fever = this.streak >= FEVER_STREAK;
    this.message = fever
      ? `FEVER ×${comboBonus(this.streak)}! “${word.toUpperCase()}” +${points} — keep the chain going!`
      : `“${word.toUpperCase()}” +${points}! Next word starts with “${word.slice(-1).toUpperCase()}”.`;
    this.messageKind = 'good';
    this.rainNewTiles(cells);
    this.selected = [];
    return { ok: true, points, word };
  }

  /** A miss costs time and breaks the streak, never the score. */
  miss(text) {
    this.message = text;
    this.messageKind = 'bad';
    this.streak = 0;
    this.timeLeft = Math.max(0, this.timeLeft - MISS_COST_SECONDS);
    this.selected = [];
    if (this.timeLeft <= 0) this.endRound();
  }

  /** Spent tiles are replaced by fresh letters; every fifth word a golden tile lands. */
  rainNewTiles(cells) {
    const rand = mulberry32((this.seed + this.found.length * 7919) >>> 0);
    const filler = 'eeeeaaaaaiiiiioooonnnnrrrrttllllsssuuudgggbbccmmppffhhvvwwyykjxqz';
    for (const cell of cells) {
      this.letters[cell] = filler[randInt(rand, filler.length)];
      this.golden.delete(cell);
    }
    if (this.found.length % 5 === 0) {
      const golden = randInt(rand, this.letters.length);
      this.golden.add(golden);
    }
    // If the board holds no next word, rain a whole fresh board in.
    if (!findHint(this.letters, this.required)) {
      const fresh = buildBoard((this.seed + this.found.length * 104729) >>> 0);
      this.letters = fresh.letters;
      this.golden = new Set();
      this.message += ' Fresh board — no chain word was left!';
    }
  }

  /** A hint shows one playable word and costs 5 seconds. */
  hint() {
    if (!this.started || this.over) return null;
    if (this.timeLeft <= HINT_COST_SECONDS) {
      this.message = 'Not enough time left for a hint.';
      this.messageKind = 'bad';
      return null;
    }
    const found = findHint(this.letters, this.required);
    if (!found) return null;
    this.timeLeft -= HINT_COST_SECONDS;
    this.hintsUsed += 1;
    this.message = `Hint: “${found.word.toUpperCase()}” is on the board — trace its tiles!`;
    this.messageKind = 'info';
    return found;
  }

  /** Shuffle the tiles for 5 points (keeps the letters, moves them around). */
  shuffleBoard() {
    if (!this.started || this.over || this.score < SHUFFLE_COST_POINTS) return false;
    const rand = mulberry32((Date.now() % 2147483647) >>> 0);
    const letters = this.letters.slice();
    for (let i = letters.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    this.letters = letters;
    this.golden = new Set();
    this.score -= SHUFFLE_COST_POINTS;
    this.shufflesUsed += 1;
    this.selected = [];
    this.message = 'Shuffled! Same letters, new places.';
    this.messageKind = 'info';
    return true;
  }

  /** One tick of the clock; call with seconds elapsed. */
  tick(seconds) {
    if (!this.started || this.over) return;
    this.timeLeft = Math.max(0, this.timeLeft - seconds);
    if (this.timeLeft <= 0) this.endRound();
  }

  endRound() {
    this.over = true;
    this.timeLeft = 0;
    this.selected = [];
  }

  /** Is `word` playable on the current board right now? */
  pathFor(word) {
    return findWordPath(word, this.letters);
  }
}
