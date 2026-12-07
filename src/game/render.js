import { H, POCKETS, R, W } from "./engine.js";

export const OX = 45;
export const OY = 45;
export const CW = W + OX * 2;
export const CH = H + OY * 2;

export const COLORS = {
  1: "#f4c20d", 2: "#1b4fbf", 3: "#d62828", 4: "#6a2c91",
  5: "#f77f00", 6: "#1b7a3a", 7: "#8b1d2c", 8: "#111111",
};
export const colorOf = (id) => COLORS[id > 8 ? id - 8 : id];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTable(ctx) {
  // wooden rail
  const wood = ctx.createLinearGradient(0, 0, 0, CH);
  wood.addColorStop(0, "#7a4a21");
  wood.addColorStop(0.5, "#5b3315");
  wood.addColorStop(1, "#6e4220");
  ctx.fillStyle = wood;
  roundRect(ctx, 0, 0, CW, CH, 28);
  ctx.fill();
  ctx.strokeStyle = "#2e1a0a";
  ctx.lineWidth = 3;
  ctx.stroke();

  // cushion band
  ctx.fillStyle = "#0b5d3a";
  roundRect(ctx, OX - 22, OY - 22, W + 44, H + 44, 10);
  ctx.fill();

  // felt
  const felt = ctx.createRadialGradient(CW / 2, CH / 2, 60, CW / 2, CH / 2, 560);
  felt.addColorStop(0, "#1f9a5c");
  felt.addColorStop(1, "#126b40");
  ctx.fillStyle = felt;
  ctx.fillRect(OX, OY, W, H);

  // diamonds
  ctx.fillStyle = "#e9d9a8";
  for (let i = 1; i < 8; i++) {
    const x = OX + (W / 8) * i;
    for (const y of [OY - 34, OY + H + 34]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 5); ctx.lineTo(x + 3.5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 3.5, y);
      ctx.fill();
    }
  }
  for (let i = 1; i < 4; i++) {
    const y = OY + (H / 4) * i;
    for (const x of [OX - 34, OX + W + 34]) {
      ctx.beginPath();
      ctx.moveTo(x - 5, y); ctx.lineTo(x, y + 3.5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y - 3.5);
      ctx.fill();
    }
  }

  // head string and foot spot
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(OX + W * 0.25, OY); ctx.lineTo(OX + W * 0.25, OY + H);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.beginPath(); ctx.arc(OX + W * 0.72, OY + H / 2, 3, 0, 7); ctx.fill();

  // pockets
  for (const p of POCKETS) {
    ctx.fillStyle = "#c9a24a";
    ctx.beginPath(); ctx.arc(OX + p.x, OY + p.y, p.r + 5, 0, 7); ctx.fill();
    ctx.fillStyle = "#050505";
    ctx.beginPath(); ctx.arc(OX + p.x, OY + p.y, p.r, 0, 7); ctx.fill();
  }
}

export function drawBall(ctx, id, x, y, r = R) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath(); ctx.ellipse(2, 3, r, r * 0.9, 0, 0, 7); ctx.fill();

  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.save(); ctx.clip();
  if (id === 0) {
    ctx.fillStyle = "#f7f4ea";
    ctx.fillRect(-r, -r, 2 * r, 2 * r);
  } else if (id > 8) {
    ctx.fillStyle = "#f7f4ea";
    ctx.fillRect(-r, -r, 2 * r, 2 * r);
    ctx.fillStyle = colorOf(id);
    ctx.fillRect(-r, -r * 0.58, 2 * r, r * 1.16);
  } else {
    ctx.fillStyle = colorOf(id);
    ctx.fillRect(-r, -r, 2 * r, 2 * r);
  }
  ctx.restore();

  if (id !== 0) {
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, 7); ctx.fill();
    ctx.fillStyle = "#111";
    ctx.font = `bold ${Math.round(r * 0.7)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(id), 0, 0.5);
  }
  const shine = ctx.createRadialGradient(-r * 0.35, -r * 0.4, 0.5, -r * 0.2, -r * 0.2, r);
  shine.addColorStop(0, "rgba(255,255,255,0.85)");
  shine.addColorStop(0.25, "rgba(255,255,255,0.1)");
  shine.addColorStop(1, "rgba(0,0,0,0.3)");
  ctx.fillStyle = shine;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.restore();
}

// Distance along a ray to the first ball (or null) and whether a ball was hit.
function rayCast(balls, ox, oy, dx, dy) {
  let best = null;
  for (const b of balls) {
    if (b.pocketed || b.id === 0) continue;
    const fx = b.x - ox;
    const fy = b.y - oy;
    const t = fx * dx + fy * dy;
    if (t <= 0) continue;
    const d2 = fx * fx + fy * fy - t * t;
    if (d2 > 4 * R * R) continue;
    const hit = t - Math.sqrt(4 * R * R - d2);
    if (!best || hit < best.t) best = { t: hit, ball: b };
  }
  let wall = Infinity;
  if (dx > 0) wall = Math.min(wall, (W - R - ox) / dx);
  if (dx < 0) wall = Math.min(wall, (R - ox) / dx);
  if (dy > 0) wall = Math.min(wall, (H - R - oy) / dy);
  if (dy < 0) wall = Math.min(wall, (R - oy) / dy);
  return best && best.t < wall ? best : { t: wall, ball: null };
}

export function draw(ctx, g) {
  ctx.clearRect(0, 0, CW, CH);
  drawTable(ctx);
  ctx.save();
  ctx.translate(OX, OY);

  const cue = g.balls[0];
  const showAim = !cue.pocketed && (g.phase === "aim" || g.phase === "thinking");

  if (showAim && (g.player === 0 || g.showAiAim)) {
    const dx = Math.cos(g.angle);
    const dy = Math.sin(g.angle);
    const hit = rayCast(g.balls, cue.x, cue.y, dx, dy);
    const ex = cue.x + dx * hit.t;
    const ey = cue.y + dy * hit.t;
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cue.x, cue.y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(ex, ey, R, 0, 7); ctx.stroke();
    if (hit.ball) {
      const nx = hit.ball.x - ex;
      const ny = hit.ball.y - ey;
      const nl = Math.hypot(nx, ny);
      ctx.strokeStyle = "rgba(255,230,120,0.8)";
      ctx.beginPath();
      ctx.moveTo(hit.ball.x, hit.ball.y);
      ctx.lineTo(hit.ball.x + (nx / nl) * 55, hit.ball.y + (ny / nl) * 55);
      ctx.stroke();
    }
  }

  for (const b of g.balls) if (!b.pocketed) drawBall(ctx, b.id, b.x, b.y);

  if (g.phase === "place" && g.player === 0) {
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.arc(cue.x, cue.y, R + 4, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }

  if (showAim) {
    const pull = 14 + (g.power / 100) * 70;
    const a = g.angle;
    const sx = cue.x - Math.cos(a) * pull;
    const sy = cue.y - Math.sin(a) * pull;
    const ex = sx - Math.cos(a) * 330;
    const ey = sy - Math.sin(a) * 330;
    const grad = ctx.createLinearGradient(sx, sy, ex, ey);
    grad.addColorStop(0, "#e8c88c");
    grad.addColorStop(0.7, "#b5793a");
    grad.addColorStop(1, "#3a2210");
    ctx.lineCap = "round";
    ctx.strokeStyle = grad;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = "#58b8d8";
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - Math.cos(a) * 4, sy - Math.sin(a) * 4); ctx.stroke();
    ctx.lineCap = "butt";
  }
  ctx.restore();
}
