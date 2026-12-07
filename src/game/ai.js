import { H, POCKETS, R, W, ballType, remaining, resolveShot, simulate } from "./engine.js";

export const LEVELS = {
  easy: { label: "Easy", sigma: 0.075 },
  medium: { label: "Medium", sigma: 0.022 },
  hard: { label: "Hard", sigma: 0.003 },
};

const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

export function legalTargets(balls, group) {
  const live = balls.filter((b) => !b.pocketed && b.id !== 0);
  if (!group) return live.filter((b) => b.id !== 8);
  if (remaining(balls, group) === 0) return live.filter((b) => b.id === 8);
  return live.filter((b) => ballType(b.id) === group);
}

function segmentBlocked(ax, ay, bx, by, balls, ignore, clearance) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  for (const o of balls) {
    if (o.pocketed || ignore.includes(o.id)) continue;
    const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.y - ay) * dy) / len2));
    if (Math.hypot(o.x - (ax + t * dx), o.y - (ay + t * dy)) < clearance) return true;
  }
  return false;
}

// Geometric pot candidates (cue -> ghost ball -> object ball -> pocket), best first.
export function candidates(balls, group) {
  const cue = balls[0];
  const out = [];
  for (const t of legalTargets(balls, group)) {
    for (const p of POCKETS) {
      const px = p.x + (p.x === 0 ? 8 : p.x === W ? -8 : 0);
      const py = p.y + (p.y <= 0 ? 8 : p.y >= H ? -8 : 0);
      const tx = px - t.x;
      const ty = py - t.y;
      const tl = Math.hypot(tx, ty);
      const gx = t.x - (tx / tl) * 2 * R;
      const gy = t.y - (ty / tl) * 2 * R;
      if (gx < R || gx > W - R || gy < R || gy > H - R) continue;
      const ax = gx - cue.x;
      const ay = gy - cue.y;
      const al = Math.hypot(ax, ay);
      if (al < 1) continue;
      const cos = (ax * tx + ay * ty) / (al * tl);
      if (cos < 0.25) continue;
      if (segmentBlocked(cue.x, cue.y, gx, gy, balls, [0, t.id], 2 * R - 1)) continue;
      if (segmentBlocked(t.x, t.y, px, py, balls, [0, t.id], 2 * R - 1)) continue;
      const total = al + tl;
      out.push({
        angle: Math.atan2(ay, ax),
        power: Math.min(100, ((total / 48 + 5) / 28) * 100),
        score: cos * 400 - total * 0.25,
      });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

function fallbackShot(balls, group) {
  const cue = balls[0];
  const ts = legalTargets(balls, group);
  const t = ts.sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y))[0];
  return { angle: Math.atan2(t.y - cue.y, t.x - cue.x), power: 55 + Math.random() * 25 };
}

function evaluate(balls, angle, power, player, groups) {
  const { balls: after, events } = simulate(balls, angle, power);
  const r = resolveShot({ player, groups, ballsBefore: balls }, events);
  if (r.winner === player) return 1000;
  if (r.winner !== null) return -1000;
  let s = 0;
  const mine = r.groups[player];
  const potted = events.pocketed.filter((id) => id !== 0);
  if (r.foul) s -= 60;
  if (r.nextPlayer === player) s += 50;
  s += potted.filter((id) => !mine || ballType(id) === mine).length * 10;
  s -= potted.filter((id) => mine && ballType(id) !== mine).length * 15;
  if (!after[0].pocketed) s -= Math.hypot(after[0].x - W / 2, after[0].y - H / 2) * 0.01;
  return s;
}

export function chooseShot(balls, level, player, groups) {
  const group = groups[player];
  const cands = candidates(balls, group);
  let shot;

  if (level === "easy") {
    if (cands.length && Math.random() < 0.6) {
      const pick = cands[Math.floor(Math.random() * Math.min(cands.length, 6))];
      shot = { angle: pick.angle, power: pick.power * (0.7 + Math.random() * 0.6) };
    } else {
      shot = { ...fallbackShot(balls, group), power: 35 + Math.random() * 50 };
    }
  } else if (level === "medium") {
    const pick = cands[0];
    shot = pick ? { angle: pick.angle, power: pick.power * (0.9 + Math.random() * 0.2) } : fallbackShot(balls, group);
  } else {
    let best = null;
    for (const c of cands.slice(0, 14)) {
      for (const pm of [0.85, 1, 1.2]) {
        const power = Math.min(100, c.power * pm);
        const score = evaluate(balls, c.angle, power, player, groups) + c.score * 0.01;
        if (!best || score > best.score) best = { angle: c.angle, power, score };
      }
    }
    if (!best || best.score < 0) {
      // No good pot: pick the least harmful legal contact.
      const cue = balls[0];
      for (const t of legalTargets(balls, group)) {
        const a = Math.atan2(t.y - cue.y, t.x - cue.x);
        for (const power of [30, 55, 80]) {
          const score = evaluate(balls, a, power, player, groups);
          if (!best || score > best.score) best = { angle: a, power, score };
        }
      }
    }
    shot = best ?? fallbackShot(balls, group);
  }

  return { angle: shot.angle + gauss() * LEVELS[level].sigma, power: Math.max(8, Math.min(100, shot.power)) };
}

export function chooseCuePlacement(balls, level, player, groups) {
  const free = (x, y) => balls.every((b) => b.id === 0 || b.pocketed || Math.hypot(b.x - x, b.y - y) > 2 * R + 2);
  const samples = [];
  for (let i = 0; i < 80 && samples.length < (level === "easy" ? 1 : 30); i++) {
    const x = R + 5 + Math.random() * (W - 2 * R - 10);
    const y = R + 5 + Math.random() * (H - 2 * R - 10);
    if (free(x, y)) samples.push({ x, y });
  }
  if (level === "easy" || samples.length === 0) return samples[0] ?? { x: W * 0.25, y: H / 2 };
  let best = samples[0];
  let bestScore = -Infinity;
  for (const s of samples) {
    const trial = balls.map((b) => (b.id === 0 ? { ...b, x: s.x, y: s.y, pocketed: false } : b));
    const c = candidates(trial, groups[player]);
    const score = c.length ? c[0].score : -1000;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}
