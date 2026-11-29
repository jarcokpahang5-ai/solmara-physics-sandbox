// Shared numbers for the Solmara sandbox: one place where the size of the
// world, the feel of gravity and the fixed simulation step are decided, so
// the physics, the scene builder and the renderer can never disagree.
export const VIEW = { width: 1280, height: 720 };
export const GROUND_Y = 648;
export const STEP = 1 / 60;
export const GRAVITY = 1500;
export const ITERATIONS = 10;
export const AIR_DRAG = 0.999;
export const RESTITUTION = 0.32;
export const GROUND_FRICTION = 0.995;
export const WALL_BOUNCE = 0.4;
export const WRECKER_RADIUS = 30;
export const WRECKER_MASS = 6;
export const BEST_KEY = 'solmara-physics-sandbox-best';

// Colours are kept here too, so a body always looks the same wherever it
// is drawn: warm wood for crates and planks, bright balls, iron wheels.
export const COLORS = {
  skyTop: '#7fb4dd',
  skyBottom: '#cfe8f5',
  hillFar: '#8fb08a',
  hillNear: '#6d9a68',
  ground: '#7a5a38',
  groundTop: '#9c7a4e',
  wood: '#b07a3e',
  woodDark: '#8a5c28',
  woodLight: '#d09a58',
  ball: ['#e84a4a', '#3c8fd6', '#f2b234', '#7bc043', '#9b59d0'],
  wheel: '#3d4a57',
  wheelHub: '#e8a13c',
  spring: '#5b6b7a',
  pin: '#2b2f36',
  rope: '#c9a35c',
};
