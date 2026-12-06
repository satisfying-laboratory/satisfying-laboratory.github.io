// The arena of the studio: its shape, its size in the picture and the look of its line.
// Loaded after the Atelier engine and plugged into it from the outside: the engine's own code is not changed.
//
// The engine only knows a round arena of one fixed size, and its crushers are built to fill that circle. So:
//   - every shape is drawn AROUND that circle (the circle fits inside the triangle, the star, the heart...): the crusher
//     always fits in whole, whatever the shape. The balls bounce on the real walls of the shape (see walls(), called
//     by collisions.js, which also switches the engine's own round wall off for the time of a move);
//   - a shape bigger than the circle would not fit in the picture, so the whole scene (walls, crusher, balls) is drawn
//     smaller, just enough to fit: that is "fit". The balls are made bigger by the same amount, so they keep the size
//     chosen in "Balls" on screen. The "Arena size" slider is one more zoom on top of it;
//   - the line of the arena is drawn here, in one of nine styles, in place of the engine's plain neon ring;
//   - in every shape but the circle, the paddles and the jaws do not turn, and their bars reach the walls.
// Checked by _outils/test_collisions.js (no ball outside the walls).
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const KEY = "sl-arena", HALF_W = 505, HALF_H = 445;   // room for the arena in the picture, around its centre (px)
  const SHAPES = [["circle", "Circle"], ["square", "Square"], ["round", "Soft square"], ["triangle", "Triangle"], ["hexagon", "Hexagon"],
    ["octagon", "Octagon"], ["star", "Star"], ["heart", "Heart"], ["capsule", "Capsule"]];
  const STYLES = [["neon", "Neon"], ["thin", "Thin"], ["rainbow", "Rainbow"], ["duo", "Two colours"], ["dashes", "Spinning dashes"],
    ["cane", "Candy cane"], ["candies", "Candies"], ["rope", "Rope"], ["chain", "Chain"]];
  const DEF = { shape: "circle", style: "neon", size: 100 };

  /* ------------------------------------------------------------ the shapes
     Each one is a closed line of points, in units of the engine's circle (1 = its radius), around the crusher's centre,
     y pointing down. Every shape contains the circle of radius 1. */
  const reg = (n, circ, start) => Array.from({ length: n }, (_, i) => { const a = (start + i * 360 / n) * Math.PI / 180; return [circ * Math.cos(a), circ * Math.sin(a)]; });
  const arcPts = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  function unitPoints(shape) {
    if (shape === "square") return [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    if (shape === "round") { const c = 0.42, k = 1 - c; return [...arcPts(k, -k, c, -90, 0, 8), ...arcPts(k, k, c, 0, 90, 8), ...arcPts(-k, k, c, 90, 180, 8), ...arcPts(-k, -k, c, 180, 270, 8)]; }
    if (shape === "triangle") return reg(3, 2, -90);
    if (shape === "hexagon") return reg(6, 1 / Math.cos(Math.PI / 6), -90);
    if (shape === "octagon") return reg(8, 1 / Math.cos(Math.PI / 8), -67.5);
    if (shape === "star") return Array.from({ length: 10 }, (_, i) => { const a = (-90 + i * 36) * Math.PI / 180, r = i % 2 ? 1.05 : 2.05; return [r * Math.cos(a), r * Math.sin(a)]; });
    if (shape === "capsule") return [...arcPts(0, -0.45, 1, 180, 360, 18), ...arcPts(0, 0.45, 1, 0, 180, 18)];
    if (shape === "heart") {
      const raw = Array.from({ length: 80 }, (_, i) => { const t = i / 80 * TAU; return [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; });
      const S = build("raw", raw);   // the biggest circle that fits in it, on its axis: that is where the crusher goes
      let best = 0, by = 0;
      for (let y = -12; y <= 16; y += 0.05) { probe(S, 0, y); if (Q.inside && Q.d > best) { best = Q.d; by = y; } }
      return raw.map(([x, y]) => [x / best * 1.04, (y - by) / best * 1.04]);
    }
    return null;
  }
  function build(name, pts) {
    const n = pts.length, S = { name, pts, n, ax: new Float64Array(n), ay: new Float64Array(n), ex: new Float64Array(n), ey: new Float64Array(n), il: new Float64Array(n), nx: new Float64Array(n), ny: new Float64Array(n) };
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, area = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1e-9;
      S.ax[i] = a[0]; S.ay[i] = a[1]; S.ex[i] = ex; S.ey[i] = ey; S.il[i] = 1 / (l * l);
      area += a[0] * b[1] - b[0] * a[1];
      x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[1]);
    }
    const sg = area >= 0 ? 1 : -1;   // which side is the inside
    for (let i = 0; i < n; i++) { const l = Math.hypot(S.ex[i], S.ey[i]) || 1e-9; S.nx[i] = -sg * S.ey[i] / l; S.ny[i] = sg * S.ex[i] / l; }
    S.area = Math.abs(area) / 2; S.bcx = (x0 + x1) / 2; S.bcy = (y0 + y1) / 2; S.halfW = (x1 - x0) / 2; S.halfH = (y1 - y0) / 2;
    S.fit = Math.min(1, HALF_W / (R * S.halfW), HALF_H / (R * S.halfH));
    return S;
  }
  /* nearest point of the walls to (x, y), and on which side of them (x, y) is. Result in Q. */
  const Q = { d: 0, qx: 0, qy: 0, e: 0, inside: false };
  function probe(S, x, y) {
    let best = 1e18, bx = 0, by = 0, be = 0, c = false;
    for (let i = 0; i < S.n; i++) {
      const ax = S.ax[i], ay = S.ay[i], ex = S.ex[i], ey = S.ey[i];
      let t = ((x - ax) * ex + (y - ay) * ey) * S.il[i]; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + ex * t, qy = ay + ey * t, d2 = (x - qx) * (x - qx) + (y - qy) * (y - qy);
      if (d2 < best) { best = d2; bx = qx; by = qy; be = i; }
      if ((ay > y) !== (ay + ey > y) && x < ax + (y - ay) * ex / ey) c = !c;
    }
    Q.d = Math.sqrt(best); Q.qx = bx; Q.qy = by; Q.e = be; Q.inside = c;
  }
  const cache = {};
  function shapeOf(name) {   // null for the circle: the engine's own round wall does the job
    if (!name || name === "circle") return null;
    if (!(name in cache)) { const p = unitPoints(name); cache[name] = p ? build(name, p) : null; }
    return cache[name];
  }

  /* ------------------------------------------------------------ the walls (called by collisions.js after every move) */
  const HIT = { nx: 0, ny: 0 };
  function place(S, s, b) {   // put a ball back inside the walls. s = size of one unit in px. True if it was touching them
    let ux = (b.x - CX) / s, uy = (b.y - CY) / s;
    const ru = b.r / s, lim = 1 - ru;
    if (lim > 0 && ux * ux + uy * uy < lim * lim) return false;   // well inside the circle that fits in every shape
    let hit = false;
    for (let pass = 0; pass < 12; pass++) {   // several goes: in a sharp tip (heart, star) one wall pushes the ball onto the other
      probe(S, ux, uy);
      if (Q.inside && Q.d >= ru - 1e-9) break;
      let nx, ny;
      if (Q.d > 1e-9) { const k = (Q.inside ? 1 : -1) / Q.d; nx = (ux - Q.qx) * k; ny = (uy - Q.qy) * k; } else { nx = S.nx[Q.e]; ny = S.ny[Q.e]; }
      ux = Q.qx + nx * ru; uy = Q.qy + ny * ru; HIT.nx = nx; HIT.ny = ny; hit = true;
    }
    if (hit) { b.x = CX + ux * s; b.y = CY + uy * s; }
    return hit;
  }
  /* the balls bounce on the walls the way they bounce on the engine's ring (same mix of mirror and chance, same use of
     the planned values that keep the first ball away from the crusher) */
  function walls(sim, vnow) {
    const A = sim.P.slArena, S = A && shapeOf(A.shape); if (!S) return;
    const s = sim.reff, smooth = sim.P.bounce !== "classic", balls = sim.balls;
    // In a big arena the very first ball can wander for a minute before the crusher catches it (the engine's plan for
    // that first catch is made for its circle). Past the moment chosen for the first pop, the walls send it back
    // towards the crusher, so the video starts for good.
    const late = sim.firstCatch === null && sim.vt > (sim.P.firstMin || 0) + 1.5;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i]; if (!place(S, s, b)) continue;
      const nx = HIT.nx, ny = HIT.ny, turn = sim.planR(sim.rng(), b.id) * 2.2 - 1.1;
      if (late) { const a = Math.atan2(CY - b.y, CX - b.x) + turn * 0.12, sp = smooth ? Math.max(1e-6, Math.hypot(b.vx, b.vy)) : vnow; b.vx = sp * Math.cos(a); b.vy = sp * Math.sin(a); }
      else if (smooth) {
        const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; }
        const sp = Math.max(1e-6, Math.hypot(b.vx, b.vy)), am = Math.atan2(b.vy, b.vx), ac = Math.atan2(ny, nx) + turn;
        const a = am + Math.atan2(Math.sin(ac - am), Math.cos(ac - am)) * 0.6;
        b.vx = sp * Math.cos(a); b.vy = sp * Math.sin(a);
      } else { const a = Math.atan2(ny, nx) + turn; b.vx = vnow * Math.cos(a); b.vy = vnow * Math.sin(a); }
    }
  }
  function keepIn(sim, b) { const A = sim.P.slArena, S = A && shapeOf(A.shape); return S ? place(S, sim.reff, b) : false; }
  function shaped(sim) { const A = sim.P && sim.P.slArena; return !!(A && shapeOf(A.shape)); }
  function gap(sim, b) {   // for the test: how far the edge of a ball is from the walls (negative = through them)
    const A = sim.P.slArena, S = A && shapeOf(A.shape); if (!S) return sim.reff - Math.hypot(b.x - CX, b.y - CY) - b.r;
    probe(S, (b.x - CX) / sim.reff, (b.y - CY) / sim.reff); return (Q.inside ? Q.d : -Q.d) * sim.reff - b.r;
  }

  /* The paddles' bars and the jaws' rails run out through the engine's ring: the engine draws them only up to the ring,
     and its crushers turn slowly inside it. In another shape a turning bar would stop in mid-air, or sweep along walls
     that are not round. So in every shape but the circle the crusher does not turn (see getParams below), and its bars
     and rails are drawn on, from where the engine stops them to the wall they go through. They are solid all the way:
     the engine's own bars are much longer than what it draws. */
  let drawn = null;   // the simulation being drawn
  function toWall(sim, x, y, dx, dy) {   // how far the walls are from (x, y), looking along (dx, dy)
    const A = sim.P.slArena, S = A && shapeOf(A.shape); if (!S) return 0;
    const s = sim.reff, px = (x - CX) / s, py = (y - CY) / s; let best = 1e9;
    for (let i = 0; i < S.n; i++) {
      const ex = S.ex[i], ey = S.ey[i], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-12) continue;
      const wx = S.ax[i] - px, wy = S.ay[i] - py, t = (wx * ey - wy * ex) / den, u = (wx * dy - wy * dx) / den;
      if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9 && t < best) best = t;
    }
    return best < 1e9 ? best * s : 0;
  }
  if (typeof Scoop !== "undefined") { const draw = Scoop.prototype.draw;
    Scoop.prototype.draw = function (g, k, t, steel, pose) {
      if (!pose && drawn && shaped(drawn)) {   // the bar: from the ring, where the engine stops it, to the wall
        const [x, y, A] = this.pose(k, t), ca = Math.cos(A), sa = Math.sin(A), hx = ca * (x - CX) + sa * (y - CY), hy = -sa * (x - CX) + ca * (y - CY);
        const from = -hx + Math.sqrt(Math.max(0, (R + 4) ** 2 - hy * hy)), to = toWall(drawn, x, y, ca, sa) + 8;
        if (to > from) {
          g.save(); g.translate(x, y); g.rotate(A); g.lineCap = "butt";
          g.beginPath(); g.moveTo(from - 8, 0); g.lineTo(to, 0);
          g.strokeStyle = steel[2][1]; g.lineWidth = this.bt; g.stroke();
          g.globalAlpha = 0.45; g.strokeStyle = steel[1][1]; g.lineWidth = this.bt * 0.35; g.stroke();
          g.restore();
        }
      }
      return draw.apply(this, arguments);
    }; }
  if (typeof Jaws !== "undefined") { const draw = Jaws.prototype.draw;
    Jaws.prototype.draw = function (g, k, t, steel, pose) {
      if (!pose && drawn && shaped(drawn)) {   // the rail: from its mount on the ring to a second mount on the wall
        const a = this.angle(t) + (k ? Math.PI : 0), gap = this.gap(t), end = R + 46 + 22, wall = toWall(drawn, CX, CY, -Math.cos(a), -Math.sin(a));
        if (wall > end - 8) {
          g.save(); g.translate(CX, CY); g.rotate(a);
          const rg = g.createLinearGradient(0, -5, 0, 5);
          rg.addColorStop(0, "#2b2f36"); rg.addColorStop(0.35, "#f4f6fa"); rg.addColorStop(0.65, "#9aa3b2"); rg.addColorStop(1, "#22262c");
          g.fillStyle = rg; g.fillRect(-wall - 4, -5, wall + 4 - end + 12, 10);
          const mg = g.createLinearGradient(0, -18, 0, 18); for (const [o, c] of steel) mg.addColorStop(o, c);
          g.fillStyle = mg; g.beginPath(); g.roundRect(-wall - 20, -18, 26, 36, 6); g.fill(); g.lineWidth = 2; g.strokeStyle = "rgba(5,5,8,0.85)"; g.stroke();
          g.restore();
        }
      }
      return draw.apply(this, arguments);
    }; }

  /* ------------------------------------------------------------ its settings (kept in this browser) */
  let st = { ...DEF };
  try { st = { ...DEF, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch {}
  st.shape = "circle";   // only the round arena is offered now (2026-12-02); the other shapes stay here, unused
  if (!STYLES.some(s => s[0] === st.style)) st.style = DEF.style;
  st.size = Math.min(110, Math.max(60, +st.size || 100));
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  function arenaOf() {
    const S = shapeOf(st.shape), z = (S ? S.fit : 1) * st.size / 100, px = CX + (S ? S.bcx * R : 0), py = CY + (S ? S.bcy * R : 0);
    return { shape: st.shape, style: st.style, z, tx: CX - z * px, ty: CY - z * py, plain: !S && st.style === "neon" && z === 1 };
  }
  const baseParams = getParams;
  window.getParams = function () {
    const P = baseParams(), S = shapeOf(st.shape);
    P.slArena = arenaOf();
    if (S) {   // a bigger room, seen from further away: bigger balls (same size on screen), and room for more or fewer of them
      const r = Math.min(24, P.ballR / S.fit), k = S.area / Math.PI;
      P.ballR = r; P.full = Math.round(fullFor(r) * k); P.cap = Math.round(capFor(r) * k); P.hardCap = Math.round(1.25 * P.cap); P.satCap = Math.round(P.satMax * P.cap);
      // in a much bigger room the balls meet the crusher less often and the video would drag (over a minute in the heart):
      // the crusher works a little faster there, so the video keeps about the same length
      const pace = Math.max(1, Math.sqrt(k / 1.3));
      P.spd0 = Math.min(5, P.spd0 * pace); P.spd1 = Math.min(5, P.spd1 * pace);
      P.sOrbit = 0; P.jOrbit = 0;   // paddles and jaws do not turn here (their bars are drawn up to the walls, see above)
    }
    return P;
  };
  function set(key, value) {
    if (st[key] === value) return;
    st[key] = value; keep();
    if (key === "shape") { onParamsChanged("slShape"); return; }   // other walls: the video starts again
    if (typeof sim !== "undefined" && sim && sim.P) { sim.P = { ...sim.P, slArena: arenaOf() }; if (!playing) renderer.draw(sim); }   // only the picture changes
  }
  { const hold = $("slHold"), inp = document.createElement("input"), out = document.createElement("output");   // the size slider, a real control like the engine's
    inp.type = "range"; inp.id = "slSize"; inp.min = 60; inp.max = 110; inp.step = 1; inp.value = st.size; out.id = "o_slSize"; out.textContent = st.size + " %";
    inp.addEventListener("input", () => { out.textContent = inp.value + " %"; set("size", +inp.value); });
    if (hold) hold.append(inp, out); }

  /* after a blast the engine drops the balls that leave the picture. Seen from further away, a ball it drops can still
     be in view: those are kept until they really are out. */
  const baseAfter = Sim.prototype.afterPhysics;
  if (baseAfter) Sim.prototype.afterPhysics = function (dt) {
    const A = this.P.slArena;
    if (!A || A.z >= 1) return baseAfter.call(this, dt);
    const before = this.balls; baseAfter.call(this, dt);
    if (this.balls.length === before.length) return;
    const kept = new Set(this.balls);
    for (const b of before) { if (kept.has(b)) continue; const sx = b.x * A.z + A.tx, sy = b.y * A.z + A.ty; if (sy < H + 80 && sx > -120 && sx < W + 120 && b.y > -1600 / A.z) this.balls.push(b); }
  };

  /* « Stay full » (no « explode », no « pressure »): the engine just cuts the video at its length (maxDur), with no ending.
     Here the ring bursts instead, like in « Burst » (slow motion, the balls fly off, the boom), early enough for the video to
     end at that same length. Done in the simulation itself, so the preview, the measured length and the export agree (this
     file is also loaded by the worker that measures the videos, smooth.js). */
  const steadyTail = (s, P) => {   // video seconds from the burst to the end of the video, as the engine counts them
    if (s.afterOn()) return P.afterExpl ?? 3.5;
    const after = typeof AFTER === "number" ? AFTER : 2.4, slow = P.slow >= 1 ? 1 : P.slow, L = P.slowLen || 0;
    let e = 0, t = 0;
    while (t < after - 1e-9 && e < 60) { const k = slow >= 1 || e >= L + 0.5 ? 1 : e < L ? slow : slow + (1 - slow) * (e - L) / 0.5; t += k / FPS; e += 1 / FPS; }
    return e;
  };
  const baseStep = Sim.prototype.step;
  Sim.prototype.step = function () {
    let P = this.P;
    if (this.slSteady === undefined) {   // first step: is it a « Stay full » video of a crusher?
      const crusher = !!(P && !P.fn && !P.br && !P.duel && !P.layers && !P.fusion && !P.slBounce && P.maxDur > 0 && P.maxDur < 1e6);
      this.slSteady = crusher && !P.explode && !P.pressure;
      if (this.slSteady) { this.P = P = { ...P, slSteadyEnd: P.maxDur, maxDur: P.maxDur + 60 }; this.slSteadyAt = Math.max(1, P.slSteadyEnd - steadyTail(this, P)); }
      // the other endings stop by themselves; maxDur (« Stay full: video length », 30 s by default) is for them only a
      // safety stop, kept at 3 minutes so that it never cuts them
      else if (crusher && P.maxDur < 180) this.P = P = { ...P, maxDur: 180 };
    }
    if (this.slSteady && this.explodeT === null && !this.done && this.vt >= this.slSteadyAt - 1e-9) this.startExplosion();
    return baseStep.call(this);
  };

  /* ------------------------------------------------------------ drawing the line of the arena */
  const trace = (g, P) => { g.beginPath(); g.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) g.lineTo(P[i][0], P[i][1]); g.closePath(); };
  function along(P, step, mult, fn) {   // evenly spaced spots all around the line: a whole number of them, a multiple of "mult"
    const n = P.length, seg = new Array(n); let L = 0;
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; L += seg[i] = Math.hypot(b[0] - a[0], b[1] - a[1]); }
    const count = Math.max(mult, Math.round(L / step / mult) * mult), sp = L / count; let i = 0, acc = 0;
    for (let k = 0; k < count; k++) {
      const d = k * sp; while (i < n - 1 && acc + seg[i] < d) { acc += seg[i]; i++; }
      const a = P[i], b = P[(i + 1) % n], f = seg[i] ? (d - acc) / seg[i] : 0;
      fn(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0]), k);
    }
  }
  const DARK = "#12060c";
  /* o: style, col (line colour), acc (second colour), lw and glow (the engine's own line width and glow, which throb
     under pressure), t (time), u (1 in the video, smaller for the little previews), cx, cy, pts(off) = the line pushed
     outwards by off px. The inner edge of every style sits on the wall itself. */
  function paint(g, o) {
    const { style, col, acc, glow, t, u } = o, thr = Math.sqrt(Math.max(1, o.lw / (5 * u)));
    g.save(); g.lineJoin = "round"; g.lineCap = "butt"; g.setLineDash([]); g.lineDashOffset = 0; g.globalAlpha = 1;
    g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = glow; g.lineWidth = o.lw;
    if (style === "thin") { g.lineWidth = Math.max(1.2 * u, o.lw * 0.36); g.shadowBlur = glow * 0.7; trace(g, o.pts(1.5 * u)); g.stroke(); g.stroke(); }
    else if (style === "rainbow" || style === "duo") {
      const gr = g.createConicGradient(style === "rainbow" ? t * 0.9 : t * 0.45, o.cx, o.cy);
      if (style === "rainbow") for (let i = 0; i <= 12; i++) gr.addColorStop(i / 12, `hsl(${i * 30} 100% 60%)`);
      else for (let i = 0; i <= 4; i++) gr.addColorStop(i / 4, i % 2 ? acc : col);
      g.strokeStyle = gr; g.lineWidth = o.lw * 1.25; trace(g, o.pts(3 * u)); g.stroke(); g.shadowBlur = 0; g.stroke();
    }
    else if (style === "dashes") { g.lineCap = "round"; g.setLineDash([30 * u, 24 * u]); g.lineDashOffset = -t * 120 * u; trace(g, o.pts(3 * u)); g.stroke(); g.stroke(); }
    else if (style === "cane") {   // candy cane: white stick, stripes in the line colour
      const w = 15 * u * thr;
      trace(g, o.pts(2 * u + w / 2));
      g.shadowBlur = glow * 0.5; g.strokeStyle = DARK; g.lineWidth = w + 5 * u; g.stroke(); g.shadowBlur = 0;
      g.strokeStyle = "#ffffff"; g.lineWidth = w; g.stroke();
      g.strokeStyle = col; g.setLineDash([w * 0.8, w * 0.8]); g.stroke(); g.setLineDash([]);
      g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = w * 0.16; trace(g, o.pts(2 * u + w * 0.3)); g.stroke();
    }
    else if (style === "candies") {   // round sweets side by side, in three colours
      const r = 10.5 * u * thr, cols = [col, acc, "#ffffff"], P = o.pts(2 * u + r);
      g.shadowBlur = glow * 0.4; g.fillStyle = DARK;
      along(P, r * 2.3, 3, (x, y) => { g.beginPath(); g.arc(x, y, r + 2.2 * u, 0, TAU); g.fill(); });
      g.shadowBlur = 0;
      along(P, r * 2.3, 3, (x, y, a, k) => {
        g.fillStyle = cols[k % 3]; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        g.fillStyle = "rgba(255,255,255,.75)"; g.beginPath(); g.arc(x - r * 0.32, y - r * 0.34, r * 0.26, 0, TAU); g.fill();
      });
    }
    else if (style === "rope") {
      const w = 13 * u * thr;
      trace(g, o.pts(2 * u + w / 2));
      g.shadowBlur = glow * 0.4; g.strokeStyle = DARK; g.lineWidth = w + 5 * u; g.stroke(); g.shadowBlur = 0;
      g.strokeStyle = mixHex("#dba862", col, 0.16); g.lineWidth = w; g.stroke();
      g.strokeStyle = "#8a5a2b"; g.setLineDash([w * 0.2, w * 0.62]); g.stroke();
      g.strokeStyle = "rgba(255,240,205,.6)"; g.lineDashOffset = -w * 0.3; g.setLineDash([w * 0.16, w * 0.66]); g.lineWidth = w * 0.7; g.stroke();
    }
    else if (style === "chain") {
      const len = 30 * u * thr, hw = len * 0.3, metal = mixHex(col, "#e8ebf4", 0.55), P = o.pts(2 * u + hw + 2.5 * u);
      const link = (flat, body) => along(P, len * 0.7, 2, (x, y, a, k) => {
        if ((k % 2 === 1) !== flat) return;
        g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = body ? metal : DARK; g.lineCap = "round";
        if (flat) { g.lineWidth = (body ? 5.5 : 9) * u * thr; g.beginPath(); g.moveTo(-len * 0.3, 0); g.lineTo(len * 0.3, 0); g.stroke(); }   // a link seen from the side
        else { g.lineWidth = (body ? 4.5 : 8) * u * thr; g.beginPath(); g.roundRect(-len / 2, -hw, len, 2 * hw, hw); g.stroke(); }             // a link seen from the front
        g.restore();
      });
      g.shadowBlur = glow * 0.4; link(true, false); g.shadowBlur = 0; link(true, true); link(false, false); link(false, true);
    }
    else { trace(g, o.pts(3 * u)); g.stroke(); g.stroke(); }   // neon: the engine's own look, on any shape
    g.restore();
  }
  const circlePts = (cx, cy, r, n) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i * TAU / n), cy + r * Math.sin(i * TAU / n)]);
  const ringPts = (S, cx, cy, r) => S ? S.pts.map(p => [cx + p[0] * r, cy + p[1] * r]) : circlePts(cx, cy, r, 160);
  let painting = false;
  function wall(g, sim, A) {   // called in place of the engine's ring, with the line colour, width and glow it had just set
    const S = shapeOf(A.shape), col = typeof g.strokeStyle === "string" ? g.strokeStyle : sim.P.ringColor;
    painting = true;
    try { paint(g, { style: A.style, col, acc: sim.P.rGlow || "#ffffff", lw: g.lineWidth, glow: g.shadowBlur, t: sim.vt, u: 1, cx: CX, cy: CY, pts: off => ringPts(S, CX, CY, sim.reff + off) }); }
    finally { painting = false; }
  }
  /* The engine draws everything itself; here its picture is steered from the outside for the time of one drawing:
     everything it draws is zoomed around the arena, except the background, the white flashes and the texts, which keep
     the whole picture; and when it comes to its ring, the line of the arena is drawn instead. */
  const baseDraw = Renderer.prototype.draw;
  Renderer.prototype.draw = function (sim) {
    const A = sim && sim.P && sim.P.slArena;
    if (!A || A.plain || sim.isFusion || sim.isLayers || sim.isBounce || sim.P.fn) return baseDraw.call(this, sim);
    const g = this.ctx, rd = this, z = A.z, zoom = z !== 1 || A.tx !== 0 || A.ty !== 0, own = !(A.shape === "circle" && A.style === "neon");
    const st0 = g.setTransform, di = g.drawImage, fr = g.fillRect, arc = g.arc, sk = g.stroke;
    let ring = 0;
    rd.slFlat = 0;
    if (zoom) {
      const flat = (fn, args) => { const m = g.getTransform(); st0.call(g, 1, 0, 0, 1, 0, 0); try { return fn.apply(g, args); } finally { st0.call(g, m.a, m.b, m.c, m.d, m.e, m.f); } };
      g.setTransform = function (a, b, c, d, e, f) { return rd.slFlat ? st0.call(g, a, b, c, d, e, f) : st0.call(g, z * a, z * b, z * c, z * d, z * e + A.tx, z * f + A.ty); };
      g.drawImage = function (img) { return img === rd.bg && !rd.slFlat ? flat(di, arguments) : di.apply(g, arguments); };
      g.fillRect = function (x, y, w, h) { return x === 0 && y === 0 && w === W && h === H && !rd.slFlat ? flat(fr, arguments) : fr.apply(g, arguments); };
    }
    if (own) {
      g.arc = function (x, y, r, a0, a1) { if (!painting && !rd.slFlat && x === CX && y === CY && a0 === 0 && a1 === TAU && Math.abs(r - (sim.reff + 3)) < 0.01) { ring = 2; return; } return arc.apply(g, arguments); };
      g.stroke = function () { if (ring && !painting) { if (ring-- === 2) wall(g, sim, A); return; } return sk.apply(g, arguments); };
    }
    const before = drawn; drawn = sim;
    try { return baseDraw.call(this, sim); }
    finally { drawn = before; delete g.setTransform; delete g.drawImage; delete g.fillRect; delete g.arc; delete g.stroke; rd.slFlat = 0; }
  };
  for (const m of ["drawTexts", "drawCounter", "drawFinale"]) {   // these keep the whole picture
    const f = Renderer.prototype[m]; if (!f) continue;
    Renderer.prototype[m] = function () { this.slFlat = (this.slFlat || 0) + 1; try { return f.apply(this, arguments); } finally { this.slFlat--; } };
  }
  /* the blast: the line of the arena breaks into pieces that fly away */
  const baseShards = Renderer.prototype.drawRingShards;
  if (baseShards) Renderer.prototype.drawRingShards = function (g, sim, a, col) {
    const A = sim.P && sim.P.slArena;
    if (!A || (A.shape === "circle" && A.style === "neon")) return baseShards.apply(this, arguments);
    const fade = Math.max(0, 1 - a / 1.4); if (fade <= 0) return;
    const Pw = ringPts(shapeOf(A.shape), CX, CY, sim.reff + 3), spots = [];
    along(Pw, 46, 1, (x, y) => spots.push([x, y]));
    g.save(); g.globalAlpha = fade; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 18; g.lineWidth = 6; g.lineCap = "round";
    for (let i = 0; i < spots.length; i++) {
      const p = spots[i], q = spots[(i + 1) % spots.length], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, d = Math.hypot(mx - CX, my - CY) || 1, rg = mulberry32(7 + i * 13);
      const sp = 500 + rg() * 600, spin = rg() * 10 - 5;
      g.save(); g.translate(mx + (mx - CX) / d * sp * a, my + (my - CY) / d * sp * a); g.rotate(spin * a);
      g.beginPath(); g.moveTo(p[0] - mx, p[1] - my); g.lineTo(q[0] - mx, q[1] - my); g.stroke(); g.restore();
    }
    g.restore();
  };

  /* ------------------------------------------------------------ for the panel: a small picture of each shape and of each style */
  function shapeIcon(name) {
    const S = shapeOf(name), pts = S ? S.pts : circlePts(0, 0, 1, 48);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const m = Math.max(x1 - x0, y1 - y0) * 0.56, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return `<svg viewBox="${(cx - m).toFixed(3)} ${(cy - m).toFixed(3)} ${(2 * m).toFixed(3)} ${(2 * m).toFixed(3)}" aria-hidden="true"><polygon points="${pts.map(p => p[0].toFixed(3) + "," + p[1].toFixed(3)).join(" ")}" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function stylePreview(canvas, name, col, acc) {
    // the whole ring, with room all around for its thickness and its glow (nothing cut off)
    const g = canvas.getContext("2d"), w = canvas.width, h = canvas.height, s = Math.min(w, h), u = s / 200, cx = w / 2, cy = h / 2, r = s * 0.31;
    g.clearRect(0, 0, w, h);
    paint(g, { style: name, col, acc, lw: 5 * u, glow: 14 * u, t: 0.7, u, cx, cy, pts: off => circlePts(cx, cy, r + off, 120) });
  }

  window.SLArena = { SHAPES, STYLES, state: st, set, shaped, walls, keepIn, gap, shapeOf, shapeIcon, stylePreview };
})();
