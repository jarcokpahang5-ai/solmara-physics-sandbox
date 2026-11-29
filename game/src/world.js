// The world: what is in the sandbox, where it starts, and what the player
// builds. The demo scene is three set pieces the player can wreck and
// rebuild — a crate tower to topple, a springy plank bridge over a gap, and
// a swinging pendulum — plus the spawn tools that let the player add balls,
// crates, planks, wheels and springs of their own.
//
// A body's `home` records where it started, so the game can tell a tower
// crate that is still standing from one that has been knocked flat.
import { COLORS, GRAVITY, GROUND_Y, VIEW, WRECKER_MASS, WRECKER_RADIUS } from './config.js';
import { makeBody, makeConstraint, makeParticle } from './physics.js';
import { pick, range } from './random.js';

const TOWER_X = 880;
const BRIDGE_X0 = 150;
const BRIDGE_X1 = 470;
const PENDULUM_X = 640;

export function createWorld(physics, random) {
  let tower = [];
  let bridgePlanks = [];
  let pendulumBall = null;
  let spawned = [];
  let score = 0;
  let toppled = new Set();
  let bridgeDown = new Set();

  function spawnBall(x, y, radius, mass, color, heavy) {
    const p = makeParticle(x, y, radius, mass ?? 1);
    const body = makeBody('ball', [p], [], {
      color: color ?? pick(random, COLORS.ball),
      heavy: heavy ?? false,
      home: { x, y },
    });
    physics.addBody(body);
    return body;
  }

  function spawnWheel(x, y) {
    const p = makeParticle(x, y, 26, 2.2);
    const body = makeBody('wheel', [p], [], {
      color: COLORS.wheel,
      angle: random() * Math.PI * 2,
      home: { x, y },
    });
    physics.addBody(body);
    return body;
  }

  function spawnBox(x, y, size, mass) {
    const h = size / 2;
    const tilt = range(random, -0.04, 0.04);
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    const corner = (dx, dy) => makeParticle(x + dx * c - dy * s, y + dx * s + dy * c, 0.5, mass ?? 1);
    const tl = corner(-h, -h);
    const tr = corner(h, -h);
    const br = corner(h, h);
    const bl = corner(-h, h);
    const rod = (a, b) => makeConstraint(a, b, 'rod', 1);
    const constraints = [
      rod(tl, tr), rod(tr, br), rod(br, bl), rod(bl, tl),
      rod(tl, br), rod(tr, bl),
    ];
    const body = makeBody('box', [tl, tr, br, bl], constraints, {
      // The corners are near-points (radius 0.5): a crate rests on the
      // flat edge below it, never on the round corner beneath it, which
      // is what keeps a stack from rolling off. The edge itself is 2 px
      // thick in collision, so the resting surface sits just above the
      // edge line.
      half: 2,
      size,
      color: COLORS.wood,
      home: { x, y },
      edges: [[tl, tr], [tr, br], [br, bl], [bl, tl]],
    });
    physics.addBody(body);
    return body;
  }

  function spawnPlank(x, y, length, angle) {
    const dx = (Math.cos(angle) * length) / 2;
    const dy = (Math.sin(angle) * length) / 2;
    const a = makeParticle(x - dx, y - dy, 4, 0.6);
    const b = makeParticle(x + dx, y + dy, 4, 0.6);
    const body = makeBody('plank', [a, b], [makeConstraint(a, b, 'rod', 1)], {
      half: 7,
      length,
      color: COLORS.woodLight,
      home: { x, y },
      edges: [[a, b]],
    });
    physics.addBody(body);
    return body;
  }

  /** A spring between two particles: soft, stretchy, drawn as a coil. */
  function spawnSpring(pa, pb) {
    const spring = makeConstraint(pa, pb, 'spring', 0.3);
    const body = makeBody('spring', [], [spring], { home: null });
    spring.owner = body;
    physics.addBody(body);
    return body;
  }

  /** A pin holds one particle still: an anchor bolted to the sky. */
  function spawnPin(x, y) {
    const p = makeParticle(x, y, 6, 0);
    const body = makeBody('pin', [p], [], { home: { x, y } });
    physics.addBody(body);
    return body;
  }

  function spawnWrecker(x, y) {
    const body = spawnBall(x, y, WRECKER_RADIUS, WRECKER_MASS, '#2b2f36', true);
    body.kind = 'wrecker';
    return body;
  }

  /** The three set pieces, built fresh each reset. */
  function buildDemo() {
    // The tower: a little pyramid of crates, three wide at the base, two
    // in the middle, one on top. Each upper crate straddles the seam
    // between two crates below, so both its bottom corners land on the
    // flat middle of an edge — never on a corner — and the stack settles
    // instead of rolling off. A 2 px gap per row lets it land gently.
    tower = [];
    const size = 52;
    const pyramid = [3, 2, 1];
    for (let row = 0; row < pyramid.length; row += 1) {
      const count = pyramid[row];
      const y = GROUND_Y - size / 2 - row * (size + 4);
      for (let i = 0; i < count; i += 1) {
        const x = TOWER_X + (i - (count - 1) / 2) * (size + 6);
        const box = spawnBox(x, y, size, 1);
        box.demo = true;
        tower.push(box);
      }
    }
    // The bridge: planks chained end to end across a gap, each joint held
    // by a soft spring so the whole span sags and bounces when crossed.
    bridgePlanks = [];
    const span = BRIDGE_X1 - BRIDGE_X0;
    const plankCount = 5;
    // Short planks with a real gap between them: neighbouring ends stay
    // out of each other's collision range, so the chain hangs instead of
    // shoving itself apart, and the springs visibly span the gaps.
    const plankLen = span / plankCount - 10;
    const bridgeY = 420;
    const leftPin = spawnPin(BRIDGE_X0, bridgeY);
    const rightPin = spawnPin(BRIDGE_X1, bridgeY);
    leftPin.demo = true;
    rightPin.demo = true;
    let prev = leftPin.particles[0];
    for (let i = 0; i < plankCount; i += 1) {
      const x = BRIDGE_X0 + ((i + 0.5) * span) / plankCount;
      const plank = spawnPlank(x, bridgeY + 6, plankLen, 0);
      plank.demo = true;
      bridgePlanks.push(plank);
      spawnSpring(prev, plank.particles[0]);
      prev = plank.particles[1];
    }
    spawnSpring(prev, rightPin.particles[0]);
    // The pendulum: a heavy ball on a stiff rope from a pin high above.
    const anchor = spawnPin(PENDULUM_X, 110);
    anchor.demo = true;
    pendulumBall = spawnBall(PENDULUM_X + 130, 330, 24, 2.5, '#e84a4a');
    pendulumBall.demo = true;
    const rope = makeConstraint(anchor.particles[0], pendulumBall.particles[0], 'rod', 1);
    const ropeBody = makeBody('rope', [], [rope], { home: null });
    rope.owner = ropeBody;
    physics.addBody(ropeBody);
    // A few loose balls on the ground to roll around and throw.
    const loose1 = spawnBall(120, GROUND_Y - 20, 18, 1);
    const loose2 = spawnBall(560, GROUND_Y - 16, 15, 1);
    loose1.demo = true;
    loose2.demo = true;
  }

  function clearSpawned() {
    for (const body of spawned.slice()) physics.removeBody(body);
    spawned = [];
  }

  function reset() {
    for (const body of physics.bodies.slice()) physics.removeBody(body);
    tower = [];
    bridgePlanks = [];
    pendulumBall = null;
    spawned = [];
    score = 0;
    toppled = new Set();
    bridgeDown = new Set();
    buildDemo();
  }

  function track(body) {
    spawned.push(body);
  }

  /** Count the tower crates still close to home and roughly level. */
  function towerStanding() {
    let standing = 0;
    for (const box of tower) {
      const c = physics.bodyCentre(box);
      const moved = Math.hypot(c.x - box.home.x, c.y - box.home.y);
      const tilt = Math.abs(physics.bodyAngle(box));
      const level = Math.min(tilt, Math.abs(tilt - Math.PI), Math.abs(tilt + Math.PI));
      if (moved < 34 && level < 0.45) standing += 1;
    }
    return standing;
  }

  /** Bridge planks that have sagged onto the ground or fallen off the span. */
  function bridgeFallen() {
    let fallen = 0;
    for (const plank of bridgePlanks) {
      const c = physics.bodyCentre(plank);
      if (c.y > 560 || c.x < BRIDGE_X0 - 20 || c.x > BRIDGE_X1 + 20) fallen += 1;
    }
    return fallen;
  }

  /** Score the wreckage: each newly toppled crate is 10 points, each newly fallen plank 5. */
  function updateScore() {
    for (const box of tower) {
      const c = physics.bodyCentre(box);
      const moved = Math.hypot(c.x - box.home.x, c.y - box.home.y);
      if (moved > 60 && !toppled.has(box.id)) {
        toppled.add(box.id);
        score += 10;
      }
    }
    for (const plank of bridgePlanks) {
      const c = physics.bodyCentre(plank);
      if ((c.y > 560 || c.x < BRIDGE_X0 - 20 || c.x > BRIDGE_X1 + 20) && !bridgeDown.has(plank.id)) {
        bridgeDown.add(plank.id);
        score += 5;
      }
    }
  }

  function getScore() {
    return score;
  }

  function getTowerTotal() {
    return tower.length;
  }

  function getBridgeTotal() {
    return bridgePlanks.length;
  }

  return {
    physics,
    reset, buildDemo, clearSpawned, track,
    spawnBall, spawnWheel, spawnBox, spawnPlank, spawnSpring, spawnPin, spawnWrecker,
    towerStanding, bridgeFallen, updateScore, getScore, getTowerTotal, getBridgeTotal,
    get tower() { return tower; },
    get bridgePlanks() { return bridgePlanks; },
    get pendulumBall() { return pendulumBall; },
  };
}
