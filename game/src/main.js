// Boot and the one loop: the world advances in fixed 1/60 s steps (several
// in a slow frame, none in a fast one), the renderer paints what is there,
// and the toolbar and the stats bar stay in step with the game. The game
// moves between three screens: title (the overlay card), play and paused,
// with a "tower toppled" banner once every crate is down.
//
// ?seed=N fixes the demo scene's jitter. ?shot=start|play|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, GRAVITY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createPhysics } from './physics.js';
import { createWorld } from './world.js';
import { ACTION_CLEAR, ACTION_PAUSE, ACTION_RESET, ACTION_WRECKER, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const TOOL_BUTTONS = ['grab', 'ball', 'box', 'plank', 'wheel', 'spring', 'erase'];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const overlay = document.getElementById('overlay');
const physics = createPhysics();
const world = createWorld(physics, createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, physics);
  // The stats bar is a DOM element the game loop normally keeps fresh;
  // a staged shot has no loop, so paint it once from the staged world.
  document.getElementById('statBodies').textContent = String(physics.bodies.length);
  document.getElementById('statTower').textContent = `${world.towerStanding()}/${world.getTowerTotal()}`;
  document.getElementById('statBridge').textContent = String(world.bridgeFallen());
  document.getElementById('statScore').textContent = String(world.getScore());
  document.getElementById('statBest').textContent = String(readBest());
  document.getElementById('statGoal').textContent = world.towerStanding() === 0
    ? 'Tower toppled! Press R to rebuild and go again.'
    : 'Goal: topple the tower!';
  let painted = 0;
  function paint() {
    renderer.draw(world, physics, scene.screen, scene.message);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  // The title card is a DOM overlay: the start shot shows it, the play
  // and end shots hide it so the wreckage fills the frame.
  overlay.classList.toggle('hidden', name !== 'start');
  // A probe reads the staged world through the same handle as the game.
  window.__game = { world, physics, screen: scene.screen };
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'title';
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let wonAnnounced = false;

  const statBodies = document.getElementById('statBodies');
  const statTower = document.getElementById('statTower');
  const statBridge = document.getElementById('statBridge');
  const statScore = document.getElementById('statScore');
  const statBest = document.getElementById('statBest');
  const statGoal = document.getElementById('statGoal');
  const pauseBtn = document.getElementById('pauseBtn');
  const gravitySlider = document.getElementById('gravity');
  const gravityVal = document.getElementById('gravityVal');

  function announce(message) {
    status.textContent = message;
  }

  function setTool(next) {
    input.setTool(next);
    for (const name of TOOL_BUTTONS) {
      const btn = document.querySelector(`[data-tool="${name}"]`);
      if (btn) btn.classList.toggle('active', name === next);
    }
  }

  function updateStats() {
    const standing = world.towerStanding();
    const score = world.getScore();
    statBodies.textContent = String(physics.bodies.length);
    statTower.textContent = `${standing}/${world.getTowerTotal()}`;
    statBridge.textContent = String(world.bridgeFallen());
    statScore.textContent = String(score);
    statBest.textContent = String(best);
    statGoal.textContent = standing === 0
      ? 'Tower toppled! Press R to rebuild and go again.'
      : 'Goal: topple the tower!';
    if (standing === 0 && !wonAnnounced) {
      wonAnnounced = true;
      announce(`Tower toppled! Score ${score}.`);
      if (score > best) {
        best = score;
        saveBest(best);
      }
    }
    if (standing > 0) wonAnnounced = false;
  }

  function startGame() {
    overlay.classList.add('hidden');
    screen = 'play';
    announce('Playing. Drag bodies to throw them, topple the tower.');
  }

  function resetScene() {
    world.reset();
    wonAnnounced = false;
    announce('Scene rebuilt.');
  }

  function dropWrecker() {
    // The wrecker falls on the tower, not on empty yard: above the crates
    // with a little sideways luck, so it sometimes clips the top crate.
    const body = world.spawnWrecker(880 + Math.random() * 120 - 60, 120);
    world.track(body);
    announce('Wrecker ball dropped.');
  }

  /** What a press on the canvas does, by the tool in hand. */
  function onDown(point) {
    if (screen === 'title') return;
    const tool = input.tool;
    if (tool === 'grab') {
      const p = physics.particleAt(point.x, point.y, 60);
      if (p && p.inv > 0) input.grab(p);
    } else if (tool === 'ball') {
      world.track(world.spawnBall(point.x, point.y, 18, 1));
    } else if (tool === 'box') {
      world.track(world.spawnBox(point.x, point.y, 48, 1));
    } else if (tool === 'plank') {
      world.track(world.spawnPlank(point.x, point.y, 130, 0));
    } else if (tool === 'wheel') {
      world.track(world.spawnWheel(point.x, point.y));
    } else if (tool === 'erase') {
      const body = physics.bodyAt(point.x, point.y, 50);
      if (body && !body.demo) physics.removeBody(body);
      else if (body) announce('That is part of the demo scene — it stays.');
    } else if (tool === 'spring') {
      const p = physics.particleAt(point.x, point.y, 60);
      if (p) input.setSpringStart(p);
    }
  }

  function onUp({ velocity, wasGrabbed }) {
    if (input.tool === 'spring') {
      const start = input.springStart;
      const point = input.pointer;
      const end = physics.particleAt(point.x, point.y, 60);
      if (start && end && start !== end) {
        world.track(world.spawnSpring(start, end));
        announce('Spring linked.');
      }
      input.setSpringStart(null);
      return;
    }
    if (wasGrabbed) {
      // The throw: the pointer's recent speed becomes the body's speed.
      const dt = STEP;
      for (const p of wasGrabbed.body.particles) {
        p.ox = p.x - velocity.x * dt;
        p.oy = p.y - velocity.y * dt;
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_PAUSE) {
      if (screen === 'play') {
        screen = 'paused';
        pauseBtn.textContent = '▶ Resume';
        announce('Paused.');
      } else if (screen === 'paused') {
        screen = 'play';
        pauseBtn.textContent = '⏸ Pause';
        announce('Playing.');
      }
    }
    if (actions & ACTION_RESET) resetScene();
    if (actions & ACTION_CLEAR) {
      world.clearSpawned();
      announce('Your builds cleared.');
    }
    if (actions & ACTION_WRECKER) dropWrecker();
  }

  input.setHandlers({ down: onDown, up: onUp });

  for (const name of TOOL_BUTTONS) {
    const btn = document.querySelector(`[data-tool="${name}"]`);
    if (btn) btn.addEventListener('click', () => setTool(name));
  }
  document.getElementById('playBtn').addEventListener('click', startGame);
  pauseBtn.addEventListener('click', () => {
    if (screen === 'play' || screen === 'paused') {
      const event = new KeyboardEvent('keydown', { code: 'Space' });
      window.dispatchEvent(event);
    }
  });
  document.getElementById('resetBtn').addEventListener('click', resetScene);
  document.getElementById('clearBtn').addEventListener('click', () => world.clearSpawned());
  document.getElementById('wreckerBtn').addEventListener('click', dropWrecker);
  gravitySlider.addEventListener('input', () => {
    const scale = Number(gravitySlider.value) / 100;
    physics.setGravityScale(scale);
    gravityVal.textContent = `${scale.toFixed(2)}×`;
  });

  // The demo scene is built before the first frame so the title screen
  // already shows the tower, the bridge and the swinging pendulum.
  world.reset();
  physics.setGravity(GRAVITY);

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === 'play') {
      while (accumulator >= STEP) {
        physics.step(STEP);
        world.updateScore();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      if (screen === 'title') {
        // The title scene stays alive behind the card: the pendulum swings.
        physics.step(STEP);
      }
    }
    updateStats();
    const showWon = screen === 'play' && world.towerStanding() === 0;
    renderer.draw(world, physics, screen === 'paused' ? 'paused' : showWon ? 'won' : 'play', showWon ? `Score ${world.getScore()}` : null);
    if (input.grabbed) {
      renderer.drawGrabLine(input.grabbed, input.pointer);
    }
  }

  // Leaving the tab pauses a running game rather than letting the tower fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      pauseBtn.textContent = '▶ Resume';
      announce('Paused.');
    }
  });

  // The game is also playable for a probe: its state is on the window.
  window.__game = { world, physics, get screen() { return screen; } };
  announce('Solmara Physics Sandbox. Press Start or click Start building.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
