// Input: the mouse and the keyboard, translated into game actions. The
// canvas listens for pointer presses; this file turns them into grabs,
// spawns and erases, and reports the tool keys and the pause/reset/clear
// keys to the main loop. Dragging a body throws it: while held, the grabbed
// particle follows the pointer, and on release its last few pointer moves
// become its velocity.
export const ACTION_PAUSE = 1;
export const ACTION_RESET = 2;
export const ACTION_CLEAR = 4;
export const ACTION_WRECKER = 8;

const TOOL_KEYS = {
  Digit1: 'ball',
  Digit2: 'box',
  Digit3: 'plank',
  Digit4: 'wheel',
  Digit5: 'spring',
  Digit6: 'erase',
  KeyG: 'grab',
};

export function createInput(canvas) {
  let tool = 'grab';
  let actions = 0;
  let pointer = { x: 0, y: 0, down: false };
  let grabbed = null;
  let grabOffset = { x: 0, y: 0 };
  let velocitySamples = [];
  let springStart = null;
  let handlers = { down: null, move: null, up: null };
  const listeners = [];

  /** The game registers what a press, a drag and a release should do. */
  function setHandlers(next) {
    handlers = { ...handlers, ...next };
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function on(eventName, target, handler) {
    target.addEventListener(eventName, handler);
    listeners.push([eventName, target, handler]);
  }

  function pointerDown(event) {
    const point = canvasPoint(event);
    pointer = { x: point.x, y: point.y, down: true };
    velocitySamples = [{ x: point.x, y: point.y, t: performance.now() }];
    if (handlers.down) handlers.down(point);
    return point;
  }

  function pointerMove(event) {
    const point = canvasPoint(event);
    pointer = { x: point.x, y: point.y, down: pointer.down };
    if (pointer.down) {
      velocitySamples.push({ x: point.x, y: point.y, t: performance.now() });
      if (velocitySamples.length > 6) velocitySamples.shift();
    }
    if (grabbed) {
      // The grabbed particle is pinned to the pointer (less its grab
      // offset); the solver drags the rest of the body along behind it.
      grabbed.x = point.x + grabOffset.x;
      grabbed.y = point.y + grabOffset.y;
      grabbed.ox = grabbed.x;
      grabbed.oy = grabbed.y;
    }
    if (handlers.move) handlers.move(point);
    return point;
  }

  /** The throw velocity from the last pointer moves, in pixels per second. */
  function releaseVelocity() {
    if (velocitySamples.length < 2) return { x: 0, y: 0 };
    const first = velocitySamples[0];
    const last = velocitySamples[velocitySamples.length - 1];
    const dt = Math.max(1, last.t - first.t) / 1000;
    return {
      x: ((last.x - first.x) / dt) * 0.9,
      y: ((last.y - first.y) / dt) * 0.9,
    };
  }

  function pointerUp() {
    pointer.down = false;
    const velocity = releaseVelocity();
    const wasGrabbed = grabbed;
    grabbed = null;
    if (handlers.up) handlers.up({ velocity, wasGrabbed });
    return { velocity, wasGrabbed };
  }

  function grab(particle) {
    grabbed = particle;
    grabOffset = { x: particle.x - pointer.x, y: particle.y - pointer.y };
  }

  function keyDown(event) {
    if (event.repeat) return;
    if (event.code === 'Space') {
      actions |= ACTION_PAUSE;
      event.preventDefault();
    } else if (event.code === 'KeyR') actions |= ACTION_RESET;
    else if (event.code === 'KeyC') actions |= ACTION_CLEAR;
    else if (event.code === 'KeyW') actions |= ACTION_WRECKER;
    else if (TOOL_KEYS[event.code]) tool = TOOL_KEYS[event.code];
  }

  on('pointerdown', canvas, pointerDown);
  on('pointermove', canvas, pointerMove);
  on('pointerup', canvas, pointerUp);
  on('pointercancel', canvas, pointerUp);
  on('keydown', window, keyDown);

  return {
    get tool() { return tool; },
    setTool(next) { tool = next; },
    get pointer() { return pointer; },
    get grabbed() { return grabbed; },
    get springStart() { return springStart; },
    setSpringStart(p) { springStart = p; },
    setHandlers,
    grab,
    pointerDown,
    pointerMove,
    pointerUp,
    releaseVelocity,
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    destroy() {
      for (const [eventName, target, handler] of listeners) {
        target.removeEventListener(eventName, handler);
      }
    },
  };
}
