// Seeded random numbers, so a daily board is the same for everyone that day
// and a screenshot seed always renders the same board.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, n) from `rand`. */
export function randInt(rand, n) {
  return Math.floor(rand() * n);
}

/** Pick one item of `items` using `rand`. */
export function pick(rand, items) {
  return items[randInt(rand, items.length)];
}

/** A fresh shuffled copy of `items`, using `rand`. */
export function shuffle(rand, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randInt(rand, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The daily seed: YYYYMMDD as a number, so every player gets one board a day. */
export function dailySeed(date = new Date()) {
  return (
    date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
  );
}
