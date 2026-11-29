// Solmara's own little physics engine: Verlet particles joined by distance
// constraints. A ball is one particle with a radius; a crate is four
// particles held square by rods and diagonals; a plank is two particles held
// apart; a wheel is one heavy particle that rolls. Everything collides as
// particles against particles, walls, the floor and the edges of other
// bodies, which keeps the solver small and the motion forgiving even when
// a tower comes down in a heap.
//
// Nothing here uses a library. Gravity, friction and bounce are plain
// numbers from config.js, and every step is a fixed 1/60 s, so the same
// starting world always falls the same way.
import { AIR_DRAG, GROUND_FRICTION, GROUND_Y, ITERATIONS, RESTITUTION, VIEW, WALL_BOUNCE } from './config.js';

let nextParticleId = 1;
let nextBodyId = 1;

/** One point of mass. `inv` is 0 for a pinned anchor, otherwise 1 / mass. */
export function makeParticle(x, y, radius, mass) {
  return {
    id: nextParticleId++,
    x, y, ox: x, oy: y,
    r: radius,
    inv: mass <= 0 ? 0 : 1 / mass,
    body: null,
  };
}

/** A distance link between two particles: a rod when stiff, a spring when soft. */
export function makeConstraint(a, b, kind, stiffness) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b,
    kind,
    rest: Math.hypot(dx, dy),
    stiffness: stiffness === undefined ? 1 : stiffness,
  };
}

/** A body is a named bundle of particles and constraints the game can spawn, move and remove as one. */
export function makeBody(kind, particles, constraints, extra) {
  const body = {
    id: nextBodyId++,
    kind,
    particles,
    constraints,
    dead: false,
    ...(extra ?? {}),
  };
  for (const p of particles) p.body = body;
  return body;
}

export function createPhysics() {
  const particles = [];
  const constraints = [];
  const bodies = [];
  let gravityScale = 1;
  let gravity = 1500;

  function addBody(body) {
    bodies.push(body);
    for (const p of body.particles) particles.push(p);
    for (const c of body.constraints) constraints.push(c);
    return body;
  }

  function removeBody(body) {
    if (body.dead) return;
    body.dead = true;
    const keep = (list, test) => {
      for (let i = list.length - 1; i >= 0; i -= 1) {
        if (test(list[i])) list.splice(i, 1);
      }
    };
    keep(particles, (p) => p.body === body);
    // A spring or rope owns its constraint even though the constraint's
    // ends belong to other bodies, so the owner check removes it too.
    keep(constraints, (c) => c.a.body === body || c.b.body === body || c.owner === body);
    keep(bodies, (b) => b === body);
  }

  function setGravity(value) {
    gravity = value;
  }

  function setGravityScale(scale) {
    gravityScale = scale;
  }

  /** Move every free particle one Verlet step under gravity. */
  function integrate(dt) {
    const g = gravity * gravityScale * dt * dt;
    for (const p of particles) {
      if (p.inv === 0) continue;
      const vx = (p.x - p.ox) * AIR_DRAG;
      const vy = (p.y - p.oy) * AIR_DRAG;
      p.ox = p.x;
      p.oy = p.y;
      p.x += vx;
      p.y += vy + g;
    }
  }

  /** Pull a constraint's two ends back toward its rest length. */
  function solveConstraint(c) {
    const dx = c.b.x - c.a.x;
    const dy = c.b.y - c.a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.0001) return;
    const total = c.a.inv + c.b.inv;
    if (total === 0) return;
    const diff = ((dist - c.rest) / dist) * c.stiffness;
    const wa = c.a.inv / total;
    const wb = c.b.inv / total;
    c.a.x += dx * diff * wa;
    c.a.y += dy * diff * wa;
    c.b.x -= dx * diff * wb;
    c.b.y -= dy * diff * wb;
  }

  /** Keep a particle inside the room, bouncing off the floor and walls. */
  function collideBounds(p) {
    if (p.inv === 0) return;
    if (p.x - p.r < 0) {
      p.x = p.r;
      p.ox = p.x + (p.x - p.ox) * WALL_BOUNCE;
    } else if (p.x + p.r > VIEW.width) {
      p.x = VIEW.width - p.r;
      p.ox = p.x + (p.x - p.ox) * WALL_BOUNCE;
    }
    if (p.y - p.r < 0) {
      p.y = p.r;
      p.oy = p.y + (p.y - p.oy) * WALL_BOUNCE;
    }
    if (p.y + p.r >= GROUND_Y) {
      const vy = p.y - p.oy;
      p.y = GROUND_Y - p.r;
      // A bounce keeps a third of the falling speed; the rest is lost, and
      // the floor scrubs sideways speed so things settle instead of sliding.
      p.oy = p.y + vy * RESTITUTION;
      p.ox = p.x - (p.x - p.ox) * GROUND_FRICTION;
    }
  }

  /** Push two overlapping particles apart, heavier one moving less. The
   * push is the overlap itself, never the overlap divided by the distance:
   * dividing by a distance near zero turns a one-pixel graze into a
   * catapult, which is how a tower used to explode the moment its crates
   * settled onto each other. */
  function collideParticles(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const min = a.r + b.r;
    const distSq = dx * dx + dy * dy;
    if (distSq >= min * min) return;
    const total = a.inv + b.inv;
    if (total === 0) return;
    const dist = Math.sqrt(distSq);
    // Two particles on top of each other have no direction between them;
    // push the upper one up and the lower one down.
    const nx = dist < 0.01 ? 0 : dx / dist;
    const ny = dist < 0.01 ? -1 : dy / dist;
    const overlap = min - dist;
    const wa = a.inv / total;
    const wb = b.inv / total;
    a.x -= nx * overlap * wa;
    a.y -= ny * overlap * wa;
    b.x += nx * overlap * wb;
    b.y += ny * overlap * wb;
  }

  /** Push a particle out of a thick segment (a box edge or a plank). Inside
   * the segment's span the push runs along its normal, so a crate resting
   * flat on another crate is pushed straight up and the stack stays put
   * instead of rolling off the corners below it. Past either end the push
   * runs out from that end's point, so a particle sitting beside a corner
   * is pushed away from the corner instead of sideways along the edge —
   * a normal drawn from a vertical edge points one way for both its sides,
   * and using it past the end was catapulting crates sideways.
   * `give` is how much of the push the segment's own ends absorb: 0 for
   * a rigid crate edge, more for a beam that should bend under a load. */
  function collideSegment(p, a, b, halfThick, give) {
    if (p === a || p === b) return;
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const len = Math.hypot(abx, aby);
    if (len < 0.0001) return;
    const ux = abx / len;
    const uy = aby / len;
    const nx = -uy;
    const ny = ux;
    const relx = p.x - a.x;
    const rely = p.y - a.y;
    const along = relx * ux + rely * uy;
    const across = relx * nx + rely * ny;
    const min = p.r + halfThick;
    if (along < -min || along > len + min || Math.abs(across) >= min) return;
    // The particle takes most of the push; the segment's ends share a
    // little, so a ball landing on a plank bends the plank instead of
    // passing through it, and a plank can be shoved by a rolling wheel.
    const total = p.inv + a.inv * give + b.inv * give;
    if (total === 0) return;
    const wp = p.inv / total;
    const wa = (a.inv * give) / total;
    const wb = (b.inv * give) / total;
    let px;
    let py;
    if (along < 0 || along > len) {
      // Past an end: push out from that end's point.
      const ex = along < 0 ? a.x : b.x;
      const ey = along < 0 ? a.y : b.y;
      const dx = p.x - ex;
      const dy = p.y - ey;
      const dist = Math.hypot(dx, dy);
      if (dist >= min || dist < 0.0001) return;
      const scale = (min - dist) / dist;
      px = dx * scale;
      py = dy * scale;
    } else {
      // Inside the span: push along the edge's normal.
      const push = (min - Math.abs(across)) * (across >= 0 ? 1 : -1);
      px = nx * push;
      py = ny * push;
    }
    p.x += px * wp;
    p.y += py * wp;
    a.x -= px * wa;
    a.y -= py * wa;
    b.x -= px * wb;
    b.y -= py * wb;
  }

  /** Every edge of every box and plank is a segment other particles can rest on. */
  function collideSegments() {
    for (const body of bodies) {
      if (body.kind !== 'box' && body.kind !== 'plank') continue;
      // How much of a push a segment's own ends absorb: a plank bends a
      // little, so things can bounce on it; a crate's edge gives only a
      // tenth, enough for a wrecker ball to shove it, too little for the
      // weight of the crate above to sag the one below.
      const give = body.kind === 'box' ? 0.1 : 0.25;
      const half = body.kind === 'box' ? body.half : 7;
      const edges = body.edges;
      for (let e = 0; e < edges.length; e += 1) {
        const [a, b] = edges[e];
        for (const p of particles) {
          if (p.body === body) continue;
          collideSegment(p, a, b, half, give);
        }
      }
    }
  }

  function step(dt) {
    integrate(dt);
    for (let i = 0; i < ITERATIONS; i += 1) {
      for (const c of constraints) solveConstraint(c);
      for (const p of particles) collideBounds(p);
      collideSegments();
      for (let a = 0; a < particles.length; a += 1) {
        for (let b = a + 1; b < particles.length; b += 1) {
          const pa = particles[a];
          const pb = particles[b];
          if (pa.body === pb.body) continue;
          collideParticles(pa, pb);
        }
      }
    }
  }

  /** The particle nearest to a point, within `maxDist`, or null. */
  function particleAt(x, y, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const p of particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  /** The body whose nearest particle is closest to a point, within `maxDist`, or null. */
  function bodyAt(x, y, maxDist) {
    const p = particleAt(x, y, maxDist);
    return p === null ? null : p.body;
  }

  /** Centre of a body: the average of its particles. */
  function bodyCentre(body) {
    let x = 0;
    let y = 0;
    for (const p of body.particles) {
      x += p.x;
      y += p.y;
    }
    return { x: x / body.particles.length, y: y / body.particles.length };
  }

  /** How fast a body's centre is moving, in pixels per second. */
  function bodySpeed(body) {
    const c = bodyCentre(body);
    const prev = { x: 0, y: 0 };
    for (const p of body.particles) {
      prev.x += p.ox;
      prev.y += p.oy;
    }
    prev.x /= body.particles.length;
    prev.y /= body.particles.length;
    return Math.hypot(c.x - prev.x, c.y - prev.y) * 60;
  }

  /** The tilt of a body's first edge, in radians: 0 when it sits level. */
  function bodyAngle(body) {
    if (body.particles.length < 2) return 0;
    const a = body.particles[0];
    const b = body.particles[1];
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  return {
    particles, constraints, bodies,
    addBody, removeBody, setGravity, setGravityScale, step,
    particleAt, bodyAt, bodyCentre, bodySpeed, bodyAngle,
  };
}
