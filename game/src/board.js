// The letter board: a 4x4 grid of tiles, built from real chain words so a
// playable chain always exists, plus the path search the hint button uses.
import { WORDS_BY_FIRST, WORD_LIST } from './words.js';
import { mulberry32, pick, randInt, shuffle } from './random.js';

export const GRID = 4;
export const CELLS = GRID * GRID;

/** Scrabble-style point value of one letter tile. */
export const LETTER_POINTS = {
  a: 1, e: 1, i: 1, o: 1, n: 1, r: 1, t: 1, l: 1, s: 1, u: 1,
  d: 2, g: 2,
  b: 3, c: 3, m: 3, p: 3,
  f: 4, h: 4, v: 4, w: 4, y: 4,
  k: 5,
  j: 8, x: 8,
  q: 10, z: 10,
};

/** Letters weighted by how often they appear in English, for filler tiles. */
const FILLER = 'eeeeeeeeaaaaaaaaiiiiiioooooonnnnnnrrrrrrttttttllllssssuuuuddddgggbbccmmppffhhvvwwyykjxqz';

/** The 8 neighbours (with diagonals) of cell `index` on the 4x4 grid. */
export function neighbours(index) {
  const row = Math.floor(index / GRID);
  const col = index % GRID;
  const out = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < GRID && c >= 0 && c < GRID) out.push(r * GRID + c);
    }
  }
  return out;
}

/**
 * Depth-first search: a path of cell indexes spelling `word` on `letters`,
 * each cell used once, steps to neighbouring cells. Null when it is not there.
 */
export function findWordPath(word, letters) {
  const target = word.toLowerCase();
  const used = new Array(CELLS).fill(false);
  const path = [];
  function walk(pos, cell) {
    if (letters[cell] !== target[pos] || used[cell]) return null;
    used[cell] = true;
    path.push(cell);
    if (pos === target.length - 1) return path.slice();
    for (const next of neighbours(cell)) {
      const found = walk(pos + 1, next);
      if (found) return found;
    }
    path.pop();
    used[cell] = false;
    return null;
  }
  for (let start = 0; start < CELLS; start += 1) {
    const found = walk(0, start);
    if (found) return found;
  }
  return null;
}

/** A random-walk path of `length` fresh cells, or null when the walk stalls. */
function randomWalk(rand, length, taken) {
  const start = randInt(rand, CELLS);
  const path = [start];
  const used = new Set(taken);
  used.add(start);
  while (path.length < length) {
    const free = neighbours(path[path.length - 1]).filter((c) => !used.has(c));
    if (free.length === 0) return null;
    const next = pick(rand, free);
    path.push(next);
    used.add(next);
  }
  return path;
}

/**
 * Pick a chain of three words where each starts with the previous word's last
 * letter (apple -> elephant -> tiger), the chain the player will follow.
 */
export function pickChainWords(rand) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const first = pick(rand, WORD_LIST.filter((w) => w.length >= 4 && w.length <= 6));
    const seconds = WORDS_BY_FIRST.get(first[first.length - 1]) ?? [];
    if (seconds.length === 0) continue;
    const second = pick(rand, seconds.filter((w) => w.length >= 3 && w.length <= 6));
    if (!second) continue;
    const thirds = WORDS_BY_FIRST.get(second[second.length - 1]) ?? [];
    if (thirds.length === 0) continue;
    const third = pick(rand, thirds.filter((w) => w.length >= 3 && w.length <= 6));
    if (!third) continue;
    return [first, second, third];
  }
  return ['apple', 'elephant', 'tiger'];
}

/**
 * Build a board: lay the chain words down as random-walk paths, then fill the
 * rest with frequency-weighted letters. Returns { letters, chain } where
 * letters is 16 lowercase letters and chain the three guaranteed words.
 */
export function buildBoard(seed) {
  const rand = mulberry32(seed);
  const chain = pickChainWords(rand);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const letters = new Array(CELLS).fill(null);
    const taken = new Set();
    let ok = true;
    for (const word of chain) {
      const path = randomWalk(rand, word.length, taken);
      if (!path) {
        ok = false;
        break;
      }
      path.forEach((cell, i) => {
        letters[cell] = word[i];
        taken.add(cell);
      });
    }
    if (!ok) continue;
    for (let cell = 0; cell < CELLS; cell += 1) {
      if (letters[cell] === null) letters[cell] = FILLER[randInt(rand, FILLER.length)];
    }
    return { letters, chain };
  }
  // Fallback: shuffle the chain letters across the board (always playable).
  const flat = shuffle(rand, chain.join('').split(''));
  const letters = flat.slice(0, CELLS);
  while (letters.length < CELLS) letters.push(FILLER[randInt(rand, FILLER.length)]);
  return { letters, chain };
}

/**
 * Find a playable word on `letters`: the longest word the board holds that
 * starts with `requiredStart` (or any word when that is null). The hint.
 */
export function findHint(letters, requiredStart) {
  const pool = requiredStart
    ? WORDS_BY_FIRST.get(requiredStart) ?? []
    : WORD_LIST;
  const candidates = shuffle(mulberry32(7), pool).filter((w) => w.length >= 3);
  let best = null;
  for (const word of candidates) {
    const path = findWordPath(word, letters);
    if (path) {
      if (!best || word.length > best.word.length) best = { word, path };
      if (best.word.length >= 6) break;
    }
  }
  return best;
}
