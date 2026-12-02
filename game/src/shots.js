// The screenshot scenes behind ?shot=start|play|combo|end. Each one plays the
// real rules forward from a fresh board with a fixed seed, steered by the same
// hint finder the player uses, so every frame is what a real game looks like
// and the same seed always gives the same frame.
import { findHint } from './board.js';

/** Play `count` words with the hint finder, selecting each word's tiles. */
export function autopilotPlay(game, count) {
  let played = 0;
  for (let round = 0; round < count; round += 1) {
    const hint = findHint(game.letters, game.required);
    if (!hint) break;
    for (const cell of hint.path) game.select(cell);
    const result = game.submit();
    if (!result.ok) break;
    played += 1;
  }
  return played;
}

/**
 * Set `game` to the named scene and return the seed used, so the shot is
 * reproducible. The clock is frozen in shot mode: the frame must not move.
 */
export function stageShot(name, game, seed = 20261203) {
  if (name === 'play') {
    game.start('random', seed);
    autopilotPlay(game, 3);
    game.timeLeft = 68;
    return seed;
  }
  if (name === 'combo') {
    game.start('random', seed);
    autopilotPlay(game, 6);
    game.timeLeft = 74;
    return seed;
  }
  if (name === 'end') {
    game.start('random', seed);
    autopilotPlay(game, 4);
    game.timeLeft = 0;
    game.endRound();
    return seed;
  }
  // Start scene: a full board sits behind the how-to-play panel, so the cover
  // shows the game as well as its rules. `started` stays false, so the panel
  // stays up and the clock stays frozen.
  game.start('random', seed);
  game.started = false;
  return seed;
}
