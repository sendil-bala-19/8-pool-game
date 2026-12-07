import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";
import { LEVELS, chooseCuePlacement, chooseShot } from "./game/ai.js";
import { H, R, W, allStopped, ballType, cloneBalls, createBalls, resolveShot, shoot, stepFrame } from "./game/engine.js";
import { CH, CW, OX, OY, draw, drawBall } from "./game/render.js";

const NAMES = ["You", "Computer"];

function BallTray({ ids }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
    ids.forEach((id, i) => drawBall(ctx, id, 15 + i * 28, 16, 12));
  }, [ids]);
  return <canvas ref={ref} width={7 * 28 + 4} height={32} />;
}

function newGame(level) {
  return {
    balls: createBalls(),
    phase: "aim",
    player: 0,
    angle: 0,
    power: 55,
    groups: [null, null],
    level,
    events: null,
    ballsBefore: null,
    showAiAim: false,
    winner: null,
    message: "Your break! Aim with the mouse, set power, then click the table.",
  };
}

export default function App() {
  const canvasRef = useRef(null);
  const gRef = useRef(newGame("medium"));
  const timers = useRef([]);
  const [level, setLevel] = useState("medium");
  const snapshot = (g) => ({
    phase: g.phase,
    player: g.player,
    groups: g.groups,
    message: g.message,
    winner: g.winner,
    power: g.power,
    balls: g.balls.map((b) => ({ id: b.id, pocketed: b.pocketed })),
  });
  const [ui, setUi] = useState(() => snapshot(gRef.current));

  const sync = useCallback(() => setUi(snapshot(gRef.current)), []);

  const later = useCallback((fn, ms) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);

  const fire = useCallback(() => {
    const g = gRef.current;
    g.ballsBefore = cloneBalls(g.balls);
    g.events = { firstHit: null, pocketed: [] };
    shoot(g.balls, g.angle, g.power);
    g.phase = "rolling";
    g.showAiAim = false;
    sync();
  }, [sync]);

  const startTurn = useCallback(() => {
    const g = gRef.current;
    if (g.winner !== null) return;
    if (g.player === 0) {
      g.phase = g.balls[0].pocketed ? "place" : "aim";
      sync();
      return;
    }
    g.phase = "thinking";
    sync();
    later(() => {
      if (g.balls[0].pocketed) {
        const p = chooseCuePlacement(g.balls, g.level, 1, g.groups);
        Object.assign(g.balls[0], { x: p.x, y: p.y, vx: 0, vy: 0, pocketed: false });
      }
      const shot = chooseShot(g.balls, g.level, 1, g.groups);
      g.angle = shot.angle;
      g.power = shot.power;
      g.showAiAim = true;
      sync();
      later(fire, 1000);
    }, 800);
  }, [fire, later, sync]);

  const finishShot = useCallback(() => {
    const g = gRef.current;
    const r = resolveShot({ player: g.player, groups: g.groups, ballsBefore: g.ballsBefore }, g.events);
    g.groups = r.groups;
    g.message = `${NAMES[g.player]}: ${r.message}`;
    if (r.winner !== null) {
      g.winner = r.winner;
      g.phase = "over";
      g.message = `${NAMES[r.winner]} win${r.winner === 0 ? "" : "s"}! ${r.message}`;
      sync();
      return;
    }
    g.player = r.nextPlayer;
    startTurn();
  }, [startTurn, sync]);

  const reset = useCallback((lv) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    gRef.current = newGame(lv);
    sync();
  }, [sync]);

  useEffect(() => {
    const ctx = canvasRef.current.getContext("2d");
    let raf;
    const loop = () => {
      const g = gRef.current;
      if (g.phase === "rolling") {
        stepFrame(g.balls, g.events);
        if (allStopped(g.balls)) finishShot();
      }
      draw(ctx, g);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [finishShot]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const toTable = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * CW - OX,
      y: ((e.clientY - rect.top) / rect.height) * CH - OY,
    };
  };

  const canPlace = (g, x, y) =>
    x > R && x < W - R && y > R && y < H - R && g.balls.every((b) => b.id === 0 || b.pocketed || Math.hypot(b.x - x, b.y - y) > 2 * R + 1);

  const onMove = (e) => {
    const g = gRef.current;
    if (g.player !== 0) return;
    const p = toTable(e);
    if (g.phase === "aim") {
      const c = g.balls[0];
      g.angle = Math.atan2(p.y - c.y, p.x - c.x);
    } else if (g.phase === "place" && canPlace(g, p.x, p.y)) {
      Object.assign(g.balls[0], { x: p.x, y: p.y, pocketed: false });
    }
  };

  const onDown = (e) => {
    const g = gRef.current;
    if (g.player !== 0) return;
    if (g.phase === "place") {
      const p = toTable(e);
      if (canPlace(g, p.x, p.y)) {
        Object.assign(g.balls[0], { x: p.x, y: p.y, pocketed: false, vx: 0, vy: 0 });
        g.phase = "aim";
        g.message = "Ball placed. Aim and shoot.";
        sync();
      }
    } else if (g.phase === "aim") {
      onMove(e);
      fire();
    }
  };

  useEffect(() => {
    const key = (e) => {
      const g = gRef.current;
      if (e.code === "Space" && g.phase === "aim" && g.player === 0) {
        e.preventDefault();
        fire();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [fire]);

  const setPower = (v) => {
    gRef.current.power = v;
    sync();
  };

  const pocketedOf = (group) => ui.balls.filter((b) => b.pocketed && ballType(b.id) === group).map((b) => b.id);
  const groupLabel = (p) => (ui.groups[p] ? (ui.groups[p] === "solid" ? "Solids (1-7)" : "Stripes (9-15)") : "Open table");
  const left = (p) => (ui.groups[p] ? ` - ${ui.balls.filter((b) => !b.pocketed && ballType(b.id) === ui.groups[p]).length} left` : "");
  const myTurn = ui.phase === "aim" && ui.player === 0;

  return (
    <main className="game">
      <h1>8-Ball Pool</h1>

      <div className="bar">
        <div className="levels" role="group" aria-label="Difficulty">
          <span>Computer level:</span>
          {Object.entries(LEVELS).map(([key, l]) => (
            <button key={key} className={level === key ? "active" : ""} onClick={() => { setLevel(key); reset(key); }}>
              {l.label}
            </button>
          ))}
        </div>
        <button onClick={() => reset(level)}>New game</button>
      </div>

      <div className="players">
        {[0, 1].map((p) => (
          <div key={p} className={`player ${ui.player === p && ui.phase !== "over" ? "turn" : ""}`}>
            <strong>{NAMES[p]}{p === 1 ? ` (${LEVELS[level].label})` : ""}</strong>
            <span>{groupLabel(p)}{left(p)}</span>
            <BallTray ids={ui.groups[p] ? pocketedOf(ui.groups[p]) : []} />
          </div>
        ))}
      </div>

      <canvas ref={canvasRef} className="table" width={CW} height={CH} onPointerMove={onMove} onPointerDown={onDown} />

      <div className={`status ${ui.winner !== null ? "over" : ""}`}>
        {ui.phase === "thinking" ? "Computer is thinking..." : ui.phase === "place" ? "Ball in hand: click anywhere on the table to place the cue ball." : ui.message}
      </div>

      <div className="controls">
        <label>
          Power
          <input type="range" min="5" max="100" value={Math.round(ui.power)} onChange={(e) => setPower(Number(e.target.value))} disabled={!myTurn} />
          <b>{Math.round(ui.power)}%</b>
        </label>
        <button className="shoot" disabled={!myTurn} onClick={fire}>Shoot (Space)</button>
      </div>
      <p className="hint">Move the mouse to aim, adjust power, then click the table or press Space to shoot. Pot all your balls, then the 8-ball.</p>
    </main>
  );
}
