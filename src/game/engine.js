// Table geometry (playfield coordinates; ball centers live inside this rectangle)
export const W = 900;
export const H = 450;
export const R = 11;
export const MAX_SPEED = 28;
const SUBSTEPS = 4;
const FRICTION = 0.985;
const STOP_SPEED = 0.04;
const CUSHION_BOUNCE = 0.78;
const BALL_BOUNCE = 0.96;

export const POCKETS = [
  { x: 0, y: 0, r: 25 },
  { x: W / 2, y: -4, r: 23 },
  { x: W, y: 0, r: 25 },
  { x: 0, y: H, r: 25 },
  { x: W / 2, y: H + 4, r: 23 },
  { x: W, y: H, r: 25 },
];

export const HEAD_X = W * 0.25;
export const FOOT_X = W * 0.72;

export const ballType = (id) => (id === 0 ? "cue" : id === 8 ? "eight" : id < 8 ? "solid" : "stripe");

export function createBalls() {
  const balls = [{ id: 0, x: HEAD_X, y: H / 2, vx: 0, vy: 0, pocketed: false }];
  // Standard triangle rack with the 8 in the middle.
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  const dx = Math.sqrt(3) * R + 0.5;
  let k = 0;
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row <= col; row++) {
      balls.push({
        id: order[k++],
        x: FOOT_X + col * dx,
        y: H / 2 + (row - col / 2) * (2 * R + 0.5),
        vx: 0,
        vy: 0,
        pocketed: false,
      });
    }
  }
  return balls;
}

export const cloneBalls = (balls) => balls.map((b) => ({ ...b }));
export const allStopped = (balls) => balls.every((b) => b.pocketed || (b.vx === 0 && b.vy === 0));

export function shoot(balls, angle, power) {
  const cue = balls[0];
  const speed = (Math.max(0, Math.min(100, power)) / 100) * MAX_SPEED;
  cue.vx = Math.cos(angle) * speed;
  cue.vy = Math.sin(angle) * speed;
}

// Advance one display frame. Mutates balls and records events.
export function stepFrame(balls, events) {
  for (let s = 0; s < SUBSTEPS; s++) substep(balls, events);
  for (const b of balls) {
    if (b.pocketed) continue;
    b.vx *= FRICTION;
    b.vy *= FRICTION;
    if (Math.hypot(b.vx, b.vy) < STOP_SPEED) {
      b.vx = 0;
      b.vy = 0;
    }
  }
}

function substep(balls, events) {
  for (const b of balls) {
    if (b.pocketed) continue;
    b.x += b.vx / SUBSTEPS;
    b.y += b.vy / SUBSTEPS;

    for (const p of POCKETS) {
      if (Math.hypot(b.x - p.x, b.y - p.y) < p.r) {
        b.pocketed = true;
        b.vx = b.vy = 0;
        events.pocketed.push(b.id);
        break;
      }
    }
    if (b.pocketed) continue;

    if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx) * CUSHION_BOUNCE; }
    else if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx) * CUSHION_BOUNCE; }
    if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) * CUSHION_BOUNCE; }
    else if (b.y > H - R) { b.y = H - R; b.vy = -Math.abs(b.vy) * CUSHION_BOUNCE; }
  }

  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (a.pocketed) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (b.pocketed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= 4 * R * R || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const overlap = 2 * R - d;
      a.x -= (nx * overlap) / 2;
      a.y -= (ny * overlap) / 2;
      b.x += (nx * overlap) / 2;
      b.y += (ny * overlap) / 2;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel > 0) {
        const imp = (rel * (1 + BALL_BOUNCE)) / 2;
        a.vx -= imp * nx;
        a.vy -= imp * ny;
        b.vx += imp * nx;
        b.vy += imp * ny;
        if (events.firstHit === null && (a.id === 0 || b.id === 0)) {
          events.firstHit = a.id === 0 ? b.id : a.id;
        }
      }
    }
  }
}

// Run a whole shot headlessly (used by the AI).
export function simulate(balls, angle, power) {
  const sim = cloneBalls(balls);
  const events = { firstHit: null, pocketed: [] };
  shoot(sim, angle, power);
  for (let f = 0; f < 2500 && !allStopped(sim); f++) stepFrame(sim, events);
  return { balls: sim, events };
}

export const remaining = (balls, type) => balls.filter((b) => !b.pocketed && ballType(b.id) === type).length;

// Rules: decide what happens after all balls stop.
export function resolveShot({ player, groups, ballsBefore }, events) {
  const mine = groups[player];
  const onEight = !!mine && remaining(ballsBefore, mine) === 0;
  const cuePotted = events.pocketed.includes(0);
  const eightPotted = events.pocketed.includes(8);
  const potted = events.pocketed.filter((id) => id !== 0 && id !== 8);

  let wrongHit;
  if (events.firstHit === null) wrongHit = true;
  else if (!mine) wrongHit = events.firstHit === 8;
  else wrongHit = !(ballType(events.firstHit) === mine || (onEight && events.firstHit === 8));

  const foul = cuePotted || wrongHit;
  const other = 1 - player;
  const res = { foul, nextPlayer: other, groups: [...groups], winner: null, message: "", cuePotted };

  if (eightPotted) {
    res.winner = !foul && onEight ? player : other;
    res.message = res.winner === player ? "Legally potted the 8-ball!" : foul ? "Fouled while potting the 8-ball." : "Potted the 8-ball too early.";
    return res;
  }

  if (!mine && !foul && potted.length) {
    const t = ballType(potted[0]);
    res.groups[player] = t;
    res.groups[other] = t === "solid" ? "stripe" : "solid";
  }
  const group = res.groups[player];
  const scored = !!group && potted.some((id) => ballType(id) === group);

  if (foul) {
    res.message = cuePotted ? "Scratch! Ball in hand." : events.firstHit === null ? "Foul: no ball hit. Ball in hand." : "Foul: wrong ball hit first. Ball in hand.";
  } else if (scored) {
    res.nextPlayer = player;
    res.message = "Nice pot - shoot again.";
  } else {
    res.message = "No pot. Turn changes.";
  }
  return res;
}
