// Everything the player sees: the board, the score bar, the word tray, the
// how-to-play panel and the end-of-round panel. Renders from the ChainGame
// state, so the same code draws the live game and the screenshots.
import { LETTER_POINTS } from './board.js';
import { comboBonus, FEVER_STREAK } from './chain.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export class Renderer {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.hintPath = [];
    this.build();
  }

  build() {
    this.root.innerHTML = '';
    const app = el('div', 'app');
    this.header = el('header', 'topbar');
    const brand = el('div', 'brand');
    brand.append(el('span', 'logo', '⛓️'), el('span', 'title', 'CHAINWORD'));
    brand.append(el('span', 'tagline', 'every word starts where the last one ended'));
    this.header.append(brand);
    const stats = el('div', 'stats');
    this.scoreBox = el('div', 'stat', '');
    this.timeBox = el('div', 'stat time', '');
    this.chainBox = el('div', 'stat', '');
    stats.append(this.scoreBox, this.timeBox, this.chainBox);
    this.header.append(stats);
    app.append(this.header);

    const main = el('main', 'main');
    const boardSide = el('section', 'board-side');
    this.requiredLine = el('p', 'required', '');
    this.boardEl = el('div', 'board');
    this.boardEl.setAttribute('role', 'grid');
    this.boardEl.setAttribute('aria-label', 'Letter board');
    this.wordTray = el('div', 'word-tray');
    this.currentWordEl = el('div', 'current-word', '');
    this.controls = el('div', 'controls');
    this.submitBtn = el('button', 'btn primary', '✓ Submit word');
    this.clearBtn = el('button', 'btn', '⌫ Clear');
    this.hintBtn = el('button', 'btn', '💡 Hint (−5s)');
    this.shuffleBtn = el('button', 'btn', '🔀 Shuffle (−5 pts)');
    this.soundBtn = el('button', 'btn', '🔊 Sound on');
    this.controls.append(this.submitBtn, this.clearBtn, this.hintBtn, this.shuffleBtn, this.soundBtn);
    this.messageEl = el('p', 'message info', '');
    boardSide.append(this.requiredLine, this.boardEl, this.wordTray, this.controls, this.messageEl);
    main.append(boardSide);

    const side = el('aside', 'side');
    const foundCard = el('section', 'card');
    foundCard.append(el('h2', '', 'Words found'));
    this.foundList = el('ol', 'found-list');
    this.foundEmpty = el('p', 'muted', 'No words yet — find your first word on the board.');
    foundCard.append(this.foundEmpty, this.foundList);
    const chainCard = el('section', 'card');
    chainCard.append(el('h2', '', 'How the chain works'));
    const example = el('p', '', '');
    example.innerHTML = '<b>APPLE</b> ends in <b>E</b> → <b>ELEPHANT</b> ends in <b>T</b> → <b>TIGER</b>. Tap neighbour tiles to spell a word, then submit. Every word earns +4 seconds — keep the chain alive!';
    chainCard.append(example);
    const tips = el('ul', 'tips');
    for (const tip of [
      'Longer words score more: 5 letters ×1.5, 6 letters ×1.8.',
      '3 good words in a row starts FEVER: double points, then triple.',
      '★ golden tiles are worth double. Rare letters pay more.',
      'A new board every day — same board for everyone, compare scores.',
    ]) tips.append(el('li', '', tip));
    chainCard.append(tips);
    side.append(foundCard, chainCard);
    main.append(side);
    app.append(main);
    app.append(el('footer', 'foot', 'CHAINWORD — an original word game. No account, no network, just letters. Built for make.fun.'));

    this.startOverlay = this.buildStartOverlay();
    this.endOverlay = this.buildEndOverlay();
    app.append(this.startOverlay, this.endOverlay);
    this.root.append(app);
  }

  buildStartOverlay() {
    const overlay = el('div', 'overlay start-overlay');
    const panel = el('div', 'panel');
    panel.append(el('h1', '', '⛓️ CHAINWORD'));
    panel.append(el('p', 'lede', 'The word game where every word starts where the last one ended.'));
    const rules = el('ol', 'rules');
    const ruleItems = [
      ['Tap neighbour tiles', 'to spell a word of 3 letters or more.'],
      ['Submit it', '— if it is a real word, its tiles vanish and fresh letters rain in.'],
      ['Chain it', '— your next word must start with the last letter of the one you just played. APPLE → ELEPHANT → TIGER.'],
      ['Beat the clock', '— 90 seconds to start, +4 seconds per word. Three good words in a row starts FEVER ×2 points.'],
    ];
    for (const [bold, rest] of ruleItems) {
      const li = el('li', '');
      li.append(el('b', '', bold), document.createTextNode(` ${rest}`));
      rules.append(li);
    }
    panel.append(rules);
    const best = this.readBests();
    const bestLine = el('p', 'best-line', best.score > 0
      ? `Your best: ${best.score} points · longest chain ${best.chain} words.`
      : 'No scores yet — your first chain starts here.');
    panel.append(bestLine);
    const buttons = el('div', 'panel-buttons');
    this.playDailyBtn = el('button', 'btn primary big', '▶ Play today’s board');
    this.playRandomBtn = el('button', 'btn big', '🎲 Random board');
    buttons.append(this.playDailyBtn, this.playRandomBtn);
    panel.append(buttons);
    panel.append(el('p', 'muted small', 'Keyboard: type letters to pick tiles · Enter submits · Esc clears. Mouse or touch works too.'));
    overlay.append(panel);
    return overlay;
  }

  buildEndOverlay() {
    const overlay = el('div', 'overlay end-overlay hidden');
    const panel = el('div', 'panel');
    this.endTitle = el('h1', '', '⏱ Time’s up!');
    this.endScore = el('p', 'end-score', '');
    this.endDetail = el('p', '', '');
    this.endBest = el('p', 'best-line', '');
    panel.append(this.endTitle, this.endScore, this.endDetail, this.endBest);
    const buttons = el('div', 'panel-buttons');
    this.againBtn = el('button', 'btn primary big', '↻ Play again');
    this.dailyBtn = el('button', 'btn big', '📅 Today’s board');
    buttons.append(this.againBtn, this.dailyBtn);
    panel.append(buttons);
    panel.append(el('p', 'muted small', 'Your score is saved on this device — come back tomorrow for a fresh board.'));
    overlay.append(panel);
    return overlay;
  }

  readBests() {
    try {
      const raw = localStorage.getItem('chainword-bests');
      if (!raw) return { score: 0, chain: 0 };
      return JSON.parse(raw);
    } catch {
      return { score: 0, chain: 0 };
    }
  }

  saveBests(score, chain) {
    try {
      const best = this.readBests();
      const next = { score: Math.max(best.score, score), chain: Math.max(best.chain, chain) };
      localStorage.setItem('chainword-bests', JSON.stringify(next));
      return next;
    } catch {
      return { score, chain };
    }
  }

  render() {
    const game = this.game;
    const fever = game.streak >= FEVER_STREAK;
    this.scoreBox.innerHTML = '';
    this.scoreBox.append(el('span', 'stat-label', 'SCORE'), el('span', 'stat-value', String(game.score)));
    this.timeBox.innerHTML = '';
    this.timeBox.append(el('span', 'stat-label', 'TIME'), el('span', 'stat-value', formatTime(game.timeLeft)));
    this.timeBox.classList.toggle('low', game.timeLeft <= 15);
    this.chainBox.innerHTML = '';
    this.chainBox.append(
      el('span', 'stat-label', 'CHAIN'),
      el('span', 'stat-value', `${game.chain} ${fever ? `· FEVER ×${comboBonus(game.streak)}` : ''}`),
    );
    this.chainBox.classList.toggle('fever', fever);

    const need = game.required;
    this.requiredLine.innerHTML = '';
    if (!game.started) {
      this.requiredLine.textContent = 'Press play to start the chain.';
    } else if (game.over) {
      this.requiredLine.textContent = 'Round over — see how you did below.';
    } else if (need === null) {
      this.requiredLine.textContent = 'First word: anything you can spell. Go!';
    } else {
      const strong = el('strong', '', need.toUpperCase());
      this.requiredLine.append(document.createTextNode('Next word must start with '), strong, document.createTextNode('.'));
    }

    this.boardEl.innerHTML = '';
    game.letters.forEach((letter, index) => {
      const tile = el('button', 'tile', letter.toUpperCase());
      tile.type = 'button';
      tile.dataset.index = String(index);
      tile.append(el('span', 'tile-points', String(LETTER_POINTS[letter] * (game.golden.has(index) ? 2 : 1))));
      if (game.golden.has(index)) tile.classList.add('golden');
      const selectedAt = game.selected.indexOf(index);
      if (selectedAt !== -1) {
        tile.classList.add('selected');
        tile.append(el('span', 'tile-order', String(selectedAt + 1)));
      }
      if (this.hintPath.includes(index)) tile.classList.add('hinted');
      const last = game.selected[game.selected.length - 1];
      if (game.started && !game.over && selectedAt === -1) {
        const reachable = game.selected.length === 0 || tile.dataset && this.isReachable(index, last);
        tile.classList.toggle('reachable', reachable);
      }
      tile.disabled = !game.started || game.over;
      this.boardEl.append(tile);
    });

    const word = game.currentWord();
    this.currentWordEl.textContent = word === '' ? 'Tap tiles to spell a word…' : word.toUpperCase();
    this.currentWordEl.classList.toggle('empty', word === '');
    this.wordTray.innerHTML = '';
    this.wordTray.append(this.currentWordEl);

    this.messageEl.textContent = game.message;
    this.messageEl.className = `message ${game.messageKind || 'info'}`;

    this.foundList.innerHTML = '';
    this.foundEmpty.style.display = game.found.length === 0 ? '' : 'none';
    for (const entry of [...game.found].reverse()) {
      const li = el('li', '');
      li.append(el('span', 'found-word', entry.word.toUpperCase()), el('span', 'found-points', `+${entry.points}`));
      this.foundList.append(li);
    }

    this.submitBtn.disabled = !game.started || game.over || game.selected.length < 3;
    this.clearBtn.disabled = !game.started || game.over || game.selected.length === 0;
    this.hintBtn.disabled = !game.started || game.over;
    this.shuffleBtn.disabled = !game.started || game.over || game.score < 5;

    this.startOverlay.classList.toggle('hidden', game.started);
    const showEnd = game.over;
    this.endOverlay.classList.toggle('hidden', !showEnd);
    if (showEnd) {
      const best = this.saveBests(game.score, game.bestChain);
      const isRecord = game.score > 0 && game.score >= best.score;
      this.endScore.textContent = `${game.score} points`;
      this.endDetail.textContent = `${game.found.length} words · longest chain ${game.bestChain} · ${game.hintsUsed} hint${game.hintsUsed === 1 ? '' : 's'}`;
      this.endBest.textContent = isRecord
        ? `🏆 New personal best! Best score ${best.score}, best chain ${best.chain}.`
        : `Best score ${best.score} · best chain ${best.chain}.`;
    }
  }

  isReachable(index, last) {
    if (last === undefined || last === null) return true;
    const row = Math.floor(index / 4);
    const col = index % 4;
    const lastRow = Math.floor(last / 4);
    const lastCol = last % 4;
    return Math.abs(row - lastRow) <= 1 && Math.abs(col - lastCol) <= 1;
  }

  /** Flash a hint path on the board for a few seconds. */
  flashHint(path) {
    this.hintPath = path;
    this.render();
    window.setTimeout(() => {
      this.hintPath = [];
      this.render();
    }, 3000);
  }
}
