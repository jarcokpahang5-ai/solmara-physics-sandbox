// The painter: everything the player sees is drawn here from the physics
// state, with plain canvas calls and no images — wood grain, ball shading,
// wheel spokes and spring coils are all lines and gradients, so the game
// loads nothing and always looks the same. Bodies carry their own colours
// from world.js; this file only decides how each kind is shaped.
import { COLORS, GROUND_Y, VIEW } from './config.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  function drawSky() {
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, COLORS.skyTop);
    sky.addColorStop(0.75, COLORS.skyBottom);
    sky.addColorStop(0.75, COLORS.hillFar);
    sky.addColorStop(1, COLORS.hillFar);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Two soft hills behind the yard, drawn as wide arcs.
    ctx.fillStyle = COLORS.hillFar;
    ctx.beginPath();
    ctx.ellipse(240, 700, 420, 130, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.hillNear;
    ctx.beginPath();
    ctx.ellipse(1050, 710, 480, 120, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // A few lazy clouds drifting across the sky.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [cx, cy, s] of [[180, 90, 1], [520, 60, 0.7], [980, 120, 0.85], [1180, 70, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 46 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30 * s, cy + 6 * s, 34 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGround() {
    ctx.fillStyle = COLORS.ground;
    ctx.fillRect(0, GROUND_Y, VIEW.width, VIEW.height - GROUND_Y);
    ctx.fillStyle = COLORS.groundTop;
    ctx.fillRect(0, GROUND_Y, VIEW.width, 10);
    // Grass tufts along the ground line.
    ctx.strokeStyle = '#5d8a4a';
    ctx.lineWidth = 2;
    for (let x = 14; x < VIEW.width; x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y + 2);
      ctx.lineTo(x - 5, GROUND_Y - 8);
      ctx.moveTo(x + 6, GROUND_Y + 2);
      ctx.lineTo(x + 10, GROUND_Y - 7);
      ctx.stroke();
    }
  }

  function drawBall(body) {
    const p = body.particles[0];
    const shine = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.1, p.x, p.y, p.r);
    shine.addColorStop(0, 'rgba(255,255,255,0.55)');
    shine.addColorStop(0.35, body.color);
    shine.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (body.heavy) {
      // The wrecker ball is iron: rivets and a darker band.
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d8d8d8';
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(p.x + Math.cos(a) * p.r * 0.78, p.y + Math.sin(a) * p.r * 0.78, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawWheel(body) {
    const p = body.particles[0];
    ctx.fillStyle = body.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Spokes turn with the wheel: the angle follows how far it has rolled.
    const angle = body.angle ?? 0;
    ctx.strokeStyle = '#c9d4dc';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i += 1) {
      const a = angle + (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(a) * (p.r - 3), p.y + Math.sin(a) * (p.r - 3));
      ctx.stroke();
    }
    ctx.fillStyle = COLORS.wheelHub;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBox(body) {
    const [tl, tr, br, bl] = body.particles;
    ctx.fillStyle = body.color;
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = COLORS.woodDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Wood grain: two lines across the crate, and corner nails.
    ctx.strokeStyle = 'rgba(90,55,20,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo((tl.x + bl.x) / 2, (tl.y + bl.y) / 2);
    ctx.lineTo((tr.x + br.x) / 2, (tr.y + br.y) / 2);
    ctx.moveTo((tl.x + tr.x) / 2, (tl.y + tr.y) / 2);
    ctx.lineTo((bl.x + br.x) / 2, (bl.y + br.y) / 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(40,25,8,0.7)';
    for (const p of body.particles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlank(body) {
    const [a, b] = body.particles;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const nx = (-dy / len) * 7;
    const ny = (dx / len) * 7;
    ctx.fillStyle = body.color;
    ctx.beginPath();
    ctx.moveTo(a.x + nx, a.y + ny);
    ctx.lineTo(b.x + nx, b.y + ny);
    ctx.lineTo(b.x - nx, b.y - ny);
    ctx.lineTo(a.x - nx, a.y - ny);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = COLORS.woodDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Grain runs along the plank.
    ctx.strokeStyle = 'rgba(90,55,20,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * 0.4, a.y + ny * 0.4);
    ctx.lineTo(b.x + nx * 0.4, b.y + ny * 0.4);
    ctx.stroke();
  }

  function drawSpring(body) {
    const c = body.constraints[0];
    if (!c) return;
    const ax = c.a.x;
    const ay = c.a.y;
    const bx = c.b.x;
    const by = c.b.y;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    // A zigzag coil between the two ends, six teeth.
    ctx.strokeStyle = COLORS.spring;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    const teeth = 6;
    for (let i = 1; i < teeth; i += 1) {
      const t = i / teeth;
      const off = i % 2 === 0 ? 7 : -7;
      ctx.lineTo(ax + dx * t + nx * off, ay + dy * t + ny * off);
    }
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  function drawPin(body) {
    const p = body.particles[0];
    ctx.fillStyle = COLORS.pin;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8d8d8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRope(body) {
    const c = body.constraints[0];
    if (!c) return;
    ctx.strokeStyle = COLORS.rope;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(c.a.x, c.a.y);
    ctx.lineTo(c.b.x, c.b.y);
    ctx.stroke();
  }

  /** A soft shadow under a body, so weight reads even before it lands. */
  function drawShadow(body, centre) {
    const height = Math.max(0, GROUND_Y - centre.y);
    const spread = Math.max(6, 46 - height * 0.05);
    const alpha = Math.max(0.05, 0.28 - height * 0.0006);
    ctx.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(centre.x, GROUND_Y + 6, spread, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBody(body, physics) {
    if (body.kind === 'spring') {
      drawSpring(body);
      return;
    }
    if (body.kind === 'rope') {
      drawRope(body);
      return;
    }
    if (body.kind === 'pin') {
      drawPin(body);
      return;
    }
    const centre = physics.bodyCentre(body);
    if (centre.y < GROUND_Y - 4) drawShadow(body, centre);
    if (body.kind === 'ball' || body.kind === 'wrecker') drawBall(body);
    else if (body.kind === 'wheel') drawWheel(body);
    else if (body.kind === 'box') drawBox(body);
    else if (body.kind === 'plank') drawPlank(body);
  }

  /** The slingshot line while the player drags a body: it shows the throw. */
  function drawGrabLine(from, to) {
    ctx.strokeStyle = 'rgba(232,161,60,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(232,161,60,0.9)';
    ctx.beginPath();
    ctx.arc(to.x, to.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBanner(text, sub) {
    ctx.fillStyle = 'rgba(16,28,40,0.82)';
    const w = 520;
    const h = sub ? 96 : 64;
    ctx.fillRect((VIEW.width - w) / 2, 24, w, h);
    ctx.strokeStyle = '#e8a13c';
    ctx.lineWidth = 2;
    ctx.strokeRect((VIEW.width - w) / 2, 24, w, h);
    ctx.fillStyle = '#f5c15c';
    ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, VIEW.width / 2, 62);
    if (sub) {
      ctx.fillStyle = '#d7e6ef';
      ctx.font = '16px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(sub, VIEW.width / 2, 92);
    }
  }

  function draw(world, physics, screen, message) {
    drawSky();
    drawGround();
    // Ropes and springs first so bodies draw over their ends.
    for (const body of physics.bodies) {
      if (body.kind === 'rope' || body.kind === 'spring') drawBody(body, physics);
    }
    for (const body of physics.bodies) {
      if (body.kind !== 'rope' && body.kind !== 'spring') drawBody(body, physics);
    }
    if (screen === 'paused') drawBanner('Paused', 'Press Space or click Resume to keep building');
    else if (screen === 'won') drawBanner('Tower toppled!', message ?? 'Every crate is down — nice throwing.');
    else if (message) drawBanner(message, null);
  }

  return { draw, drawGrabLine };
}
