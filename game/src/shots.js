// The screenshot scenes behind ?shot=start|play|end. Each one plays the
// real simulation forward from a fresh world for a fixed number of steps,
// so the frame is what a short game really looks like and the same seed
// always gives the same frame.
//
// - start: the demo scene after a second of settling — tower whole, bridge
//   swaying, pendulum mid-swing, toolbar on show.
// - play: a wrecker ball is hurled at the tower and the scene runs three
//   seconds — crates mid-air, the tower mid-collapse.
// - end: the same wreck runs eight seconds — the tower is down, the balls
//   have settled, and the score from the topple is on show.
import { GROUND_Y, STEP } from './config.js';

const SETTLE_SECONDS = 1;
const PLAY_SECONDS = 1.2;
const END_SECONDS = 8;

/** Drop a wrecker ball onto the tower's top crate: a straight drop from
 * high above, so its whole fall drives the top crate down through the
 * pyramid instead of glancing off a corner. The second wrecker falls a
 * little to the right, to finish whatever is still standing. */
function hurlWrecker(world, physics, fromRight) {
  const x = fromRight ? 920 : 860;
  const vx = fromRight ? -40 : 0;
  const wrecker = world.spawnWrecker(x, 100);
  const p = wrecker.particles[0];
  // Verlet velocity is the gap between now and last step: set the old
  // position back along the throw so the ball flies at the tower.
  p.ox = p.x - vx * STEP;
  p.oy = p.y;
  return wrecker;
}

function stepFor(world, physics, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    physics.step(STEP);
    world.updateScore();
  }
}

/**
 * Set `world` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it and the message to show.
 */
export function stageShot(name, world, physics) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    stepFor(world, physics, SETTLE_SECONDS);
    return { screen: 'title', message: null };
  }
  hurlWrecker(world, physics);
  if (name === 'end') {
    // Halfway through, a second wrecker comes in from the right so the
    // tower really comes down instead of only losing its top storey.
    stepFor(world, physics, END_SECONDS / 2);
    hurlWrecker(world, physics, true);
    stepFor(world, physics, END_SECONDS / 2);
    const standing = world.towerStanding();
    const score = world.getScore();
    if (standing === 0) return { screen: 'won', message: `Score ${score} — tower down!` };
    return { screen: 'play', message: `Tower standing: ${standing}/${world.getTowerTotal()} — Score ${score}` };
  }
  stepFor(world, physics, PLAY_SECONDS);
  return { screen: 'play', message: null };
}
