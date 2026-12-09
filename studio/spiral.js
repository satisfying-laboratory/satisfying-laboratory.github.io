// Theme "Spiral" (online since 2026-12-09).
// A mix of two references (2026-12-09). At the top, a ring covered with rainbow spikes but for one opening (as in the
// TikTok « The Butterfly Effect of a Bouncing Ball »): coloured balls appear in the middle, bounce with gravity (each bounce
// plays the next note of a tune) and die grey on the spikes. Only one gets out, at the very end: the ring then falls to
// dust, and the ball drops into a spiral track lined with teeth (as in the « It gets FASTER until it hits the CENTER »
// game): it breaks the teeth, faster and faster, up to the sun in the middle, which it smashes; balls pour out of it.
// The picture is drawn mirrored (the opening on the lower left, like the TikTok); the physics is not.
// Same seed + same settings = the same video, picture by picture.
// Loaded after the Atelier engine and plugged into it from the outside, like bounce.js: the engine's code is not changed.
(function () {
  "use strict";
  const FPS_ = 60, SUB_ = 6, DT = 1 / FPS_ / SUB_, W_ = 1080, H_ = 1920, CELL = 48, TAU_ = Math.PI * 2;
  const FADE = 0.75;   // how long a ball takes to evaporate, rolling back, at the end of a run
  const JUMP = 0;   // no jump: a new ball just falls from the middle of the ring (with a little sideways speed)
  const G_TOP = 950;   // gravity in the ring (softer: the balls bounce higher); the spiral keeps spG
  const E_WALL = 0.98, E_DEAD = 0.96, KICK = 520;   // KICK: a dead ball always sends a ball off at this speed at least (a little bumper: no ball falls asleep on the pile)   // how much of its speed a ball keeps when it bounces on the walls, on a dead ball
  const SIM_DEF = { spBall: 30, spSpikes: 36, spPlates: 300, spLaunch: 0, spG: 1500, spCost: 21000, spMaxDead: 1e9, spFinale: 240, spTail: 2.85, spLen: 60 };
  const HERO_V = 450, PAY = 1.6, EMIT = 1.2, STREAM = 5000;   // STREAM: px/s of the balls of the end along the spiral and up the tube
  let BURST = 2.0;   // once the balls of the end have filled everything, it all falls apart at once
  // HERO_V: the winning ball never goes slower than this in the spiral; PAY: seconds from its start to the end of the video
  function hslHex(h, s, l) {
    s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return "#" + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
  }
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  /* ---- the layout: every wall meets the next one exactly (the tube's right wall carries on the arena's circle, its left
     wall meets the circle and the spiral, the spiral starts where the tube ends) */
  function layout(P) {
    const G = { C: { x: 520, y: 1290 }, A: 360, pitch: Math.round(P.spBall * 10 / 3), goldR: 42, R: 300, spikeH: 30 };   // pitch: the width of the opening, of the tube and of the corridor (two turns of teeth)
    G.b = G.pitch / TAU_; G.r = phi => G.A - G.b * phi;
    G.xr = G.C.x + G.A; G.xl = G.xr - G.pitch;
    G.Ca = { x: G.xr - G.R, y: 660 };
    G.aOpen = Math.acos((G.xl - G.Ca.x) / G.R);                   // the opening: from 0 (rightmost point) down to here
    G.yl = G.Ca.y + G.R * Math.sin(G.aOpen);
    G.aGap = G.aOpen;                                             // the opening ends where the tube's left wall starts
    G.sp1 = G.aOpen + 6 * Math.PI / 180; G.sp2 = TAU_ - 1.5 * Math.PI / 180;   // spikes all round the ring, but for the opening
    G.phiMax = TAU_ * Math.max(1.5, Math.min(3, Math.floor((G.A - G.pitch - (G.goldR + 8)) / G.pitch * 2) / 2)); G.wallEnd = G.phiMax + TAU_;   // as many turns of teeth as fit around the sun
    G.pt = phi => ({ x: G.C.x + G.r(phi) * Math.cos(phi), y: G.C.y + G.r(phi) * Math.sin(phi) });
    // the walls as two smooth lines (for the drawing) and as short segments (for the physics)
    const arc = [], n1 = 220;
    for (let i = 0; i <= n1; i++) { const a = G.aGap + (TAU_ - G.aGap) * i / n1; arc.push({ x: G.Ca.x + G.R * Math.cos(a), y: G.Ca.y + G.R * Math.sin(a) }); }
    const spiral = [], n2 = Math.ceil(G.wallEnd / 0.02);
    for (let i = 0; i <= n2; i++) spiral.push(G.pt(G.wallEnd * i / n2));
    G.arcN = arc.length; G.line1 = [...arc, ...spiral];                                // arena → right side of the tube → the whole spiral
    G.line2 = [{ x: G.xl, y: G.yl }, { x: G.xl, y: G.C.y }];      // left side of the tube
    const segs = [];
    const addLine = (pts, e) => { for (let i = 0; i < pts.length - 1; i++) segs.push({ ax: pts[i].x, ay: pts[i].y, bx: pts[i + 1].x, by: pts[i + 1].y, e, kind: "wall", alive: true }); };
    addLine(arc, E_WALL); for (const sg of segs) sg.ring = true; addLine([arc[arc.length - 1], spiral[0]], E_WALL); addLine(spiral, 0.8); addLine(G.line2, E_WALL);
    for (const sg of segs) if (sg.e === E_WALL) sg.rim = true;   // the rims of the arena and of the tube play the melody
    // plates, evenly spaced along the middle of the corridor
    const K = 4000, cum = [0]; let L = 0;
    for (let i = 1; i <= K; i++) { const phi = G.phiMax * i / K; L += (G.r(phi) - G.pitch / 2) * (G.phiMax / K); cum.push(L); }
    G.plates = [];
    const N = Math.round(L / 8.3), phis = [];   // one tooth every 8 px or so
    for (let k = 0, j = 0; k <= N; k++) { const s = k / N * L; while (j < K && cum[j + 1] < s) j++; phis.push(G.phiMax * j / K); }
    for (let k = 0; k < N; k++) {
      const phi = (phis[k] + phis[k + 1]) / 2, ro = G.r(phi) - 1, ri = G.r(phi) - G.pitch + 1, c = Math.cos(phi), s = Math.sin(phi);
      const p = { ax: G.C.x + ri * c, ay: G.C.y + ri * s, bx: G.C.x + ro * c, by: G.C.y + ro * s, e: 0.15, kind: "plate", alive: true, phi, a0: phis[k], a1: phis[k + 1], col: 0, idx: k };
      segs.push(p); G.plates.push(p);
    }
    G.segs = segs;
    G.cols = Math.ceil(W_ / CELL); G.rows = Math.ceil(H_ / CELL); G.grid = Array.from({ length: G.cols * G.rows }, () => []);
    const pad = P.spBall + 14;   // a wall is listed in every cell a ball touching it can have its centre in
    segs.forEach((s, i) => {
      const x0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - pad) / CELL)), x1 = Math.min(G.cols - 1, Math.floor((Math.max(s.ax, s.bx) + pad) / CELL));
      const y0 = Math.max(0, Math.floor((Math.min(s.ay, s.by) - pad) / CELL)), y1 = Math.min(G.rows - 1, Math.floor((Math.max(s.ay, s.by) + pad) / CELL));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) G.grid[y * G.cols + x].push(i);
    });
    // the way out for the balls of the end: from the end of the corridor (at the gold ball) to the top of the tube
    { const pts = [], gold0 = 6, K1 = 160, K2 = 3000;
      // half a turn inside the pocket, from the place of the gold ball (broken by then) out to the end of the corridor
      for (let i = 0; i <= K1; i++) { const f = i / K1, ph = G.phiMax + Math.PI * (1 - f), rr = gold0 + (G.r(G.phiMax) - G.pitch / 2 - gold0) * f * f * (3 - 2 * f); pts.push([G.C.x + rr * Math.cos(ph), G.C.y + rr * Math.sin(ph)]); }
      for (let i = 1; i <= K2; i++) { const ph = G.phiMax * (1 - i / K2), rr = G.r(ph) - G.pitch / 2; pts.push([G.C.x + rr * Math.cos(ph), G.C.y + rr * Math.sin(ph)]); }   // the corridor
      for (let y = G.C.y - 4; y > G.yl - 14; y -= 4) pts.push([G.xl + G.pitch / 2, y]);   // the tube
      G.path = pts; G.pathS = [0];
      for (let i = 1; i < pts.length; i++) G.pathS.push(G.pathS[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      G.pathL = G.pathS[pts.length - 1]; }
    G.spikes = []; for (let i = 0; i < P.spSpikes; i++) G.spikes.push(G.sp1 + (G.sp2 - G.sp1) * (i + 0.5) / P.spSpikes);
    return G;
  }

  /* ---- simulation */
  class SpiralSim {
    constructor(P0) {
      const P = this.P = { ...SIM_DEF, ...P0 };
      this.isSpiral = true; this.G = layout(P);
      this.rand = rng(((P.seed >>> 0) || 1) * 7919 + 13);
      const pr = rng(((P.seed >>> 0) || 1) * 31 + 5); for (const p of this.G.plates) p.col = Math.floor(pr() * 3);
      this.ball = null; this.dead = []; this.launched = 0; this.broken = 0; this.respawnAt = 0.3; this.gone = [];
      this.finaleT = null; this.fballs = []; this.spawned = 0; this.parts = []; this.sfx = []; this.shown = 0;
      // fields the engine reads on any simulation
      this.pops = []; this.impacts = []; this.elims = []; this.impactsV = []; this.elimsV = []; this.events = [];
      this.explodeT = null; this.explodeVT = null; this.capT = null; this.cnt = null; this.winner = null; this.firstPop = null;
      this.t = 0; this.vt = 0; this.frame = 0; this.done = false; this.endT = null;
      this.ts = 1; this.exitAt = Math.max(6, +P.spLen - PAY - (30 - P.spBall) * 0.4);   // smaller balls: a longer track, so the last run goes in a little earlier this.hero = false;
      // THE RUNS: K balls get through the opening over the video (2 for 30 s, 4 for 1 min). Each one breaks part of the
      // teeth and crashes on the rest; the next one goes further (and starts faster). Only the last reaches the sun.
      { const L = +P.spLen, K = this.runs = Math.max(2, Math.round(L / 15)), rr = rng(((P.seed >>> 0) || 1) * 101 + 9), N = this.G.plates.length;
        this.runAt = []; this.targets = [];
        for (let i = 0; i < K - 1; i++) { this.runAt.push(this.exitAt * (i + 1) / K * (0.88 + 0.1 * rr())); this.targets.push(Math.round(N * (i + 1) / K * (0.78 + 0.16 * rr()))); }
        // the goals sit on the climbs of the spiral (the left half of a turn, on the way up; a run can only stop going up),
        // spread evenly over all the climbing teeth
        const pls = this.G.plates, ups = [];
        for (let k = 0; k < N - 20; k++) { const th = pls[k].phi % TAU_; if (th >= 0.6 * Math.PI && th <= 1.12 * Math.PI) ups.push(k); }
        for (let i = 0; i < this.targets.length; i++) {
          let j = Math.min(ups.length - 1, Math.floor(ups.length * (i + 0.6 + 0.3 * rr()) / (K - 1)));
          while (i && j < ups.length - 1 && ups[j] < this.targets[i - 1] + 22) j++;   // far enough after the previous goal
          this.targets[i] = ups[j];
        }
        this.runIdx = 0; this.progPhi = -1; }   // ts: speed of the physics (slow motion at the last plate)
    }
    count() { return this.launched + this.spawned; }
    lastPopT() { return this.lastPop ?? -9; }
    snd(type, v) { this.sfx.push({ t: this.t, type, v: v || 0 }); }
    musOn() { this.musOffAt = undefined; if (!this.musPlaying) { this.musPlaying = true; this.musT = this.t; this.snd("mus", 1); } }   // (a pause on its way is cancelled)
    musOff() { this.musOffAt = undefined; if (this.musPlaying) { this.musPlaying = false; this.snd("mus", 0); } }
    note() {   // a bounce: the song plays again (from where it stopped) while the ball goes up
      const b = this.ball; if (this.P.spMusBounce !== false && !(b && b.musHold)) this.musOn(); if (b) b.rising = true;
      if (this.t - (this.lastNote ?? -1) < 0.07) return; this.lastNote = this.t; this.snd("note", this.notes = (this.notes || 0) + 1); }   // the next note of the melody
    burst(x, y, n, col, sp, life) {
      const r = this.rand;
      for (let i = 0; i < n && this.parts.length < 1500; i++) { const a = r() * TAU_, s = sp * (0.3 + r()); this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * (0.6 + 0.6 * r()), age: 0, col, sz: 3 + r() * 4 }); }
    }
    // where a new ball appears: above the spikes, still, so that it falls straight down. A few spots are tried unseen
    // first: most balls must die (on the spikes, or after bouncing on the dead ones), one in 2 to 4 (1 to 3 failures first) gets into the opening
    // it appears still, jumps up a little (JUMP px/s, straight up) and falls back: room is kept above it for the jump
    spawnSpot(x) { return { x, y: this.G.Ca.y - this.G.R * 0.2 }; }   // in the middle of the ring, as in the reference
    trial(x, sticky, vx) {   // sticky: the ball dies as soon as it touches the pile of dead balls (when the spikes are all covered)
      const G = this.G, P = this.P, o = this.spawnSpot(x), b = { x: o.x, y: o.y, vx: vx || 0, vy: -JUMP };
      const mx = G.Ca.x + G.R * Math.cos(G.aGap / 2), my = G.Ca.y + G.R * Math.sin(G.aGap / 2); let miss = 1e9;
      const res = end => ({ end, time: i / (FPS_ * SUB_), miss, bounces: bn });
      let i = 0, rest = 0, bn = 0;
      for (; i < 12 * FPS_ * SUB_; i++) {
        miss = Math.min(miss, Math.hypot(b.x - mx, b.y - my));
        b.vy += G_TOP * DT; b.x += b.vx * DT; b.y += b.vy * DT;
        this.collide(b, P.spBall, false, true);
        for (const d of this.dead) { if (d.fade !== null) continue; let nx = b.x - d.x, ny = b.y - d.y; const dd = Math.hypot(nx, ny), m = P.spBall * 2; if (sticky && dd < m) return res("spike"); if (dd < m && dd > 1e-6) { nx /= dd; ny /= dd; b.x = d.x + nx * m; b.y = d.y + ny * m; const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= (1 + E_DEAD) * vn * nx; b.vy -= (1 + E_DEAD) * vn * ny; bn++; const out = b.vx * nx + b.vy * ny; if (out < KICK) { b.vx += nx * (KICK - out); b.vy += ny * (KICK - out); } } } }
        if (i === 7 * FPS_ * SUB_) sticky = true;   // after 7 s of bouncing it sticks to the pile at its next touch (the same rule as the real ball)
        if (b.y > G.yl + 90 && b.x > G.xl) return res("exit");   // well down the tube
        if (this.onSpike(b)) return res("spike");
        rest = Math.hypot(b.vx, b.vy) < 25 ? rest + DT : 0; if (rest > 0.6) return res("rest");   // it would come to rest: not a failure on the spikes
      }
      return res("none");
    }
    // THE SCRIPT (what keeps people watching is the wait): every ball fails, closer and closer to the opening as the video
    // goes on, until the one that gets in, just before the end. It breaks every plate in one go, and the video ends soon after.
    spawn() {
      const G = this.G, r = this.rand, E = this.runIdx < this.runs - 1 ? this.runAt[this.runIdx] : this.exitAt;   // when the next run is due
      const want = this.t + 2.2 >= E ? "exit" : "spike", fails = [], wins = [], rests = [], nones = [];
      let x = null;
      for (let k = 0; k < (want === "exit" ? 280 : 80); k++) {   // 26 spots, more if none gives what is wanted
        if (k >= 26 && (want === "exit" ? wins.length : fails.length || rests.length)) break;
        const wide = want === "exit" && k >= 26, c = G.Ca.x + (r() - 0.5) * G.R * (wide ? 1.6 : 0.9), vx = (r() - 0.5) * (wide ? 2400 : 1100), tr = this.trial(c, false, vx);   // wider and wilder tries when the winner is due
        ({ exit: wins, spike: fails, rest: fails, none: nones })[tr.end].push({ c, vx, ...tr });   // coming to rest on the pile is a failure too
      }
      let sticky = false;
      if (want === "spike" && !fails.length) {   // the spikes are covered by the dead balls: this one will stick to the pile
        sticky = true;
        for (let k = 0; k < 26 && !fails.length; k++) { const c = G.Ca.x + (r() - 0.5) * G.R * 0.9, vx = (r() - 0.5) * 1100, tr = this.trial(c, true, vx); if (tr.end === "spike") fails.push({ c, vx, ...tr }); }
      }
      let pick = null;
      if (want === "exit" && wins.length) { const q = wins.filter(o => o.time > 1.2 && o.time < 3.5); pick = (q.length ? q : wins).sort((a, b) => a.time - b.time)[0]; x = pick.c; }   // a quick way in (not too quick: a few bounces first)
      // a failure must not run past the moment the winner is due
      const due = E - 1 - this.t, fit = fails.filter(o => o.time < due);
      if (want === "spike" && fit.length) fails.splice(0, fails.length, ...fit);
      else if (want === "spike" && wins.length && (this.t + 6 >= E || (this.runIdx >= this.runs - 1 && this.t + 8 >= E))) {   // the winner goes a little early: every failure would run long past the moment, or (last run) a way in exists now
        const q = wins.filter(o => o.time > 1.2 && o.time < 3.5); pick = (q.length ? q : wins).sort((a, b) => a.time - b.time)[0]; x = pick.c;
      }
      const hero = x !== null;
      if (!hero && fails.length) {   // a near miss, more and more often as the wait goes on (rather failures that bounce first)
        const f = Math.min(1, this.t / E), lively = fails.filter(o => o.bounces >= 2 && o.time < 5), quick = lively.length ? lively : fails.filter(o => o.time < 3.5), l = (quick.length ? quick : fails).sort((a, b) => a.miss - b.miss);
        pick = want === "exit" ? fails.slice().sort((a, b) => a.time - b.time)[0]   // the winner is due but no way in was found: a quick failure, to try again soon
          : l[r() < 0.25 + 0.65 * f ? Math.floor(r() * Math.min(2, l.length)) : Math.floor(r() * l.length)];
        x = pick.c;
      }
      // no failure on the spikes: a ball that comes to rest on the dead ones; never a spot that was not tried, nor one into the opening
      if (x === null) { pick = rests[0] || nones[0] || wins[0]; x = pick.c; }
      const o = this.spawnSpot(x), hue = (this.launched * 47 + (this.P.seed >>> 0) * 13) % 360;
      this.ball = { x: o.x, y: o.y, vx: pick.vx, vy: -JUMP, col: hslHex(hue, 95, 58), ci: this.launched, slow: 0, idle: 0, age: 0, born: this.t, trail: [], maxPhi: -1, back: 0, hero, sticky: sticky && !hero };
      if (hero) { this.hero = true; const b = this.ball; b.run = this.runIdx; b.final = this.runIdx >= this.runs - 1; b.target = b.final ? G.plates.length : this.targets[this.runIdx]; b.startBroken = this.broken; }
      this.launched++; this.snd("spawn");
    }
    onSpike(b) {
      const G = this.G, ax = b.x - G.Ca.x, ay = b.y - G.Ca.y, dist = Math.hypot(ax, ay);
      if (!(dist > G.R - G.spikeH - this.P.spBall * 0.5 && dist < G.R + 2)) return false;
      let ang = Math.atan2(ay, ax); if (ang < 0) ang += TAU_;
      return ang > G.sp1 && ang < G.sp2;
    }
    // how far along the corridor a point is (angle along the spiral; below 0 in the tube)
    phiOf(x, y) {
      const G = this.G; if (y < G.C.y && x > G.xl - 2) return -(G.C.y - y) / 100;
      let th = Math.atan2(y - G.C.y, x - G.C.x); if (th < 0) th += TAU_;
      const d = Math.hypot(x - G.C.x, y - G.C.y), k = Math.max(0, Math.floor((G.A - G.b * th - d) / G.pitch));
      return th + TAU_ * k;
    }
    // a ball that can't go further fades out where it is (drawn by « gone »), the next one starts soon after
    retire(kind) {
      const b = this.ball; if (!b) return;
      if (kind === "spike") {
        this.fails = (this.fails || 0) + 1;
        this.dead.push({ x: b.x, y: b.y, fade: null });
        const alive = this.dead.filter(d => d.fade === null);
        if (alive.length > this.P.spMaxDead) alive[0].fade = this.t;
        this.burst(b.x, b.y, 16, "p" + b.ci, 260, 0.5); this.musOff(); this.snd("spike");   // a puff of its colour; the song stops dead
        this.respawnAt = this.t + 0.35;
      } else {
        this.gone.push({ x: b.x, y: b.y, t: this.t, col: "p" + b.ci }); this.snd("fade");
        if (b.maxPhi > -1) { this.fails = 0; this.need = 1 + Math.floor(this.rand() * 3); }   // it went in: the next ones fail again a few times
        this.respawnAt = this.t + 0.4;
      }
      this.ball = null;
    }
    collide(b, R, main, dry) {
      const G = this.G, cx = Math.floor(b.x / CELL), cy = Math.floor(b.y / CELL);
      if (cx < 0 || cy < 0 || cx >= G.cols || cy >= G.rows) return;
      const list = G.grid[cy * G.cols + cx];
      for (let k = 0; k < list.length; k++) {
        const s = G.segs[list[k]]; if (!s.alive || (dry && s.kind === "plate")) continue;
        const dx = s.bx - s.ax, dy = s.by - s.ay, L2 = dx * dx + dy * dy;
        let t = ((b.x - s.ax) * dx + (b.y - s.ay) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        let nx = b.x - (s.ax + t * dx), ny = b.y - (s.ay + t * dy); const d2 = nx * nx + ny * ny;
        if (d2 >= R * R) continue;
        const d = Math.sqrt(d2) || 1e-6; nx /= d; ny /= d;
        const vn = b.vx * nx + b.vy * ny;
        if (s.kind === "plate" && main) {
          // breaking a plate costs the same energy each time: the ball slows down smoothly and keeps its direction
          const v2 = b.vx * b.vx + b.vy * b.vy;
          {   // a plate never holds the ball: it always breaks; it takes some speed, never all of it (gravity does the rest)
            if (b.hero) {   // a tooth brakes it: it takes energy, a lot once this run has gone far enough. Going down, gravity keeps it moving
              const over = !b.final && this.broken >= b.target, cost = b.final ? 2500 : over ? 90000 : 6000, fl = b.vy > -40 ? 260 : 0;   // only a clear climb can stop it
              const n2 = Math.max(v2 - cost, Math.min(v2, fl * fl)), k2 = Math.sqrt(n2 / Math.max(v2, 1)); b.vx *= k2; b.vy *= k2;
            }
            s.alive = false; s.t = this.t; this.broken++; b.idle = 0;
            this.burst((s.ax + s.bx) / 2, (s.ay + s.by) / 2, 3, s.col, 160, 0.5);
            if (this.t - (this.lastPlate ?? -1) >= 0.028) { this.lastPlate = this.t; this.snd("pnote", this.broken / G.plates.length); }
            if (this.broken >= G.plates.length && this.allBroken === undefined) this.allBroken = this.t;   // the winner now goes for the gold ball
            continue;
          }
        }
        b.x += nx * (R - d); b.y += ny * (R - d);
        if (vn < 0) {
          const e = main || dry ? s.e : s.rim ? 1 : 0.15;   // the balls of the end: they slide along the spiral (pushed by the stream), and bounce freely in the tube and the arena
          b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
          if (main && !dry && -vn > 180 && s.kind === "wall") { if (s.rim) this.note(); else this.snd("bounce", -vn); }
        }
      }
    }
    noCross(b) {   // finale balls pushed by their neighbours never jump over a thin wall
      const G = this.G;
      for (const [x, y] of [[b.x, b.y], [b.px, b.py]]) {
        const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
        if (cx < 0 || cy < 0 || cx >= G.cols || cy >= G.rows) continue;
        for (const i of G.grid[cy * G.cols + cx]) {
          const s = G.segs[i]; if (!s.alive) continue;
          const ex = s.bx - s.ax, ey = s.by - s.ay, mx = b.x - b.px, my = b.y - b.py, den = mx * ey - my * ex;
          if (Math.abs(den) < 1e-9) continue;
          const u = ((s.ax - b.px) * ey - (s.ay - b.py) * ex) / den, v = ((s.ax - b.px) * my - (s.ay - b.py) * mx) / den;
          if (u >= 0 && u <= 1 && v >= 0 && v <= 1) { b.x = b.px; b.y = b.py; const L = Math.hypot(ex, ey), nx = -ey / L, ny = ex / L, vn = b.vx * nx + b.vy * ny; b.vx -= 1.8 * vn * nx; b.vy -= 1.8 * vn * ny; return; }
        }
      }
    }
    /* THE END (as in the reference video): from the last plate, balls come out of the gold ball one after the other
       (spFinale in EMIT s), with no gravity: they bounce everywhere, spread through the spiral, up the tube and all over the
       arena. At BURST s everything explodes, the arena too: balls, dead balls and every wall. The video ends at spTail. */
    // a run that ends: the ball bursts against the teeth left; the next balls fall in the ring again
    evaporate(b) {   // it fades away in a little cloud of its colour, rising
      const r = this.rand;
      for (let i = 0; i < 14 && this.parts.length < 1500; i++) { const a = r() * TAU_, d = r() * this.P.spBall * 0.6; this.parts.push({ x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, vx: (r() - 0.5) * 120 + b.vx * 0.3, vy: -60 - r() * 200 + b.vy * 0.3, g: -120, life: 0.5 + r() * 0.4, age: 0, col: "p" + b.ci, sz: 3 + r() * 4 }); }
      this.musOff();   // nothing is left where it was: it faded out while rolling back
      this.progPhi = Math.max(this.progPhi, b.maxPhi);
      this.ball = null; this.hero = false; this.runIdx++; this.respawnAt = this.t + 0.9;
    }
    crashRun(b) {
      this.burst(b.x, b.y, 46, b.col, 520, 0.8); this.snd("spike"); this.snd("fade");
      this.progPhi = Math.max(this.progPhi, b.maxPhi);
      this.ball = null; this.hero = false; this.runIdx++; this.respawnAt = this.t + 0.9;
    }
    // the winner is out: the ring and its spikes fall to dust (the dead balls stay where they are)
    breakRing() {
      const G = this.G, r = this.rand; this.ringT = this.t; this.snd("fade"); this.snd("pop");
      for (const sg of G.segs) if (sg.ring) sg.alive = false;
      this.ringBits = [];
      for (let i = 0; i < 700; i++) {   // coloured dust all along the ring
        const a = G.aGap + r() * (TAU_ - G.aGap), rr = G.R - r() * G.spikeH, out = a + (r() - 0.5) * 0.9, v = 120 + r() * 700;
        this.ringBits.push({ x: G.Ca.x + rr * Math.cos(a), y: G.Ca.y + rr * Math.sin(a), vx: Math.cos(out) * v, vy: Math.sin(out) * v - 150, a, sz: 2 + r() * 5 });
      }
    }
    startFinale() {
      if (this.finaleT !== null) return;
      this.finaleT = this.t; this.snd("finale"); this.snd("pnote", 1);
      if (this.P.spMusEnd !== false) this.musOn(); else this.musOff();   // the end: with or without the song
      this.ball = null;   // it went into the gold ball
      this.spawned = 0; this.exploded = null; this.fballs = [];
      // the gold ball breaks: gold pieces fly out
      const r = this.rand, G = this.G; this.goldBits = [];
      for (let i = 0; i < 46; i++) { const a = r() * TAU_, v = 200 + r() * 900, d = r() * G.goldR * 0.8; this.goldBits.push({ x: G.C.x + Math.cos(a) * d, y: G.C.y + Math.sin(a) * d, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4 + r() * 9 }); }
      this.burst(G.C.x, G.C.y, 50, "gold", 700, 0.8);
    }
    step() {
      if (this.done) return;
      const P = this.P, G = this.G;
      const h = DT * this.ts;
      for (let s = 0; s < SUB_; s++) {
        this.t += DT;
        if (!this.ball && !this.hero && this.finaleT === null && this.t >= this.respawnAt) this.spawn();
        if (this.musOffAt !== undefined && this.t >= this.musOffAt) this.musOff();
        const b = this.ball;
        if (b && b.recoilAt !== undefined) {   // the end of a run: it rolls back a few centimetres, slower and slower, then evaporates
          // it stalled on a climb: gravity rolls it back, and it evaporates on the way, a little cloud rising from it
          b.vy += P.spG * h; const k = 1 - 0.6 * h; b.vx *= k; b.vy *= k; b.x += b.vx * h; b.y += b.vy * h; this.collide(b, P.spBall, false, true);
          if (s === 0 && this.frame % 2 === 0) { const r = this.rand; for (let j = 0; j < 3; j++) { const a = r() * TAU_, d = r() * P.spBall; this.parts.push({ x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, vx: (r() - 0.5) * 100 + b.vx * 0.3, vy: -60 - r() * 160 + b.vy * 0.3, g: -120, life: 0.6 + r() * 0.4, age: 0, col: "p" + b.ci, sz: 3 + r() * 5 }); } }
          if (this.t - b.recoilAt > FADE) this.evaporate(b);
          continue;
        }
        if (b) {
          b.vy += (b.y > G.yl + 90 ? P.spG : G_TOP) * h; b.x += b.vx * h; b.y += b.vy * h; b.age += h;
          this.collide(b, P.spBall, true);
          if (!this.ball) continue;
          let stuck = false;
          if (!b.hero && b.age > 7) b.sticky = true;   // bouncing for 7 s: it will stick to the pile at its next touch
          for (const d of this.dead) {   // dead balls are solid (a « sticky » ball dies on them instead)
            if (d.fade !== null) continue;
            let nx = b.x - d.x, ny = b.y - d.y; const dd = Math.hypot(nx, ny), m = P.spBall * 2;
            if (b.sticky && dd < m) { stuck = true; break; }
            if (dd < m && dd > 1e-6) { nx /= dd; ny /= dd; b.x = d.x + nx * m; b.y = d.y + ny * m; const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= (1 + E_DEAD) * vn * nx; b.vy -= (1 + E_DEAD) * vn * ny; if (-vn > 180) this.note(); const out = b.vx * nx + b.vy * ny; if (out < KICK) { b.vx += nx * (KICK - out); b.vy += ny * (KICK - out); } } }
          }
          if (stuck) { this.retire("spike"); continue; }
          { let nx = b.x - G.C.x, ny = b.y - G.C.y; const dd = Math.hypot(nx, ny), m = P.spBall + G.goldR;   // the gold ball
            if (dd < m && b.hero && this.allBroken !== undefined) { this.startFinale(); continue; }   // the winner smashes it
            if (dd < m) { nx /= dd; ny /= dd; b.x = G.C.x + nx * m; b.y = G.C.y + ny * m; const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; } } }
          if (this.onSpike(b)) { this.retire("spike"); continue; }
          if (b.rising && !b.musHold && b.vy >= 0 && P.spMusPause !== false) { b.rising = false; this.musOffAt = Math.max(this.t, (this.musT ?? 0) + 0.15); }   // at the top of its bounce the song pauses (at least 0.15 s per bounce)
          const sp = Math.hypot(b.vx, b.vy);
          if (sp > 2600) { b.vx *= 2600 / sp; b.vy *= 2600 / sp; }
          // no brake: gravity alone stops it on a climb. It is gone once it rolls back (it no longer moves on) or stops
          const inSpiral = b.y > G.yl + 90;   // well down the tube (below where the unseen trials stop): nothing special happens above it, so a trial and the real ball always match
          // real physics: it may roll back down, gravity speeds it up again and it can go back at the plates; very
          // little friction while it breaks plates, more after 2.5 s without breaking any: the swings die out and it settles. It
          // fades once it has really settled (slow for 0.2 s), or after 6 s without breaking anything
          if (b.hero) {   // the winner: faster and faster on the track (every tooth it breaks adds speed)
            if (inSpiral && !b.musHold) { b.musHold = true; if (P.spMusRun !== false) this.musOn(); else this.musOff(); }   // through the opening: the song plays on, the whole run
            if (inSpiral) {   // real gravity. Before its goal a run never stalls (it keeps some speed); after it, only gravity and the teeth act
              const over = !b.final && this.broken >= b.target, vmin = b.final ? 450 : over ? 0 : 330;
              if (sp < vmin && sp > 1) { const k = vmin / sp; b.vx *= k; b.vy *= k; }
              b.idle += DT; const ph = this.phiOf(b.x, b.y); if (ph > b.maxPhi && ph <= G.phiMax + 0.3) b.maxPhi = ph;
              if (over && b.overAt === undefined) b.overAt = this.t;
              if (over && b.vy > -40 && sp < 260 && sp > 1) { const k = 260 / sp; b.vx *= k; b.vy *= k; }   // never stopped going down or along the bottom of a turn
              b.still = over && sp < 40 ? (b.still || 0) + DT : 0;
              // the run is over once it starts to roll back, or has come to rest, or (at worst) 4 s after its goal
              if (over && b.recoilAt === undefined && (ph < b.maxPhi - 0.02 || b.still > 0.4 || this.t - b.overAt > 4)) { b.recoilAt = this.t; this.snd("fade"); }   // its evaporating sound starts now
            }
            if (this.allBroken !== undefined) {   // every plate is broken: it heads for the gold ball
              const dx = G.C.x - b.x, dy = G.C.y - b.y, d = Math.hypot(dx, dy) || 1, v = Math.max(1100, Math.hypot(b.vx, b.vy)), k = Math.min(1, 9 * DT); b.vx += (dx / d * v - b.vx) * k; b.vy += (dy / d * v - b.vy) * k;   // it turns towards it (no orbit)
              if (this.t - this.allBroken > 3) this.startFinale();
            }
            if (b.idle > 9) { if (b.final) this.startFinale(); else { this.crashRun(b); continue; } }
            else if (!inSpiral && b.age > 8) { this.hero = false; this.retire("fade"); }   // never in: the next ball gets its chance
            continue;
          }
          if (inSpiral) { const ph = this.phiOf(b.x, b.y); if (ph > b.maxPhi) b.maxPhi = ph; b.idle += DT; const k = 1 - (b.idle > 2.5 ? 1.5 : 0.06) * DT; b.vx *= k; b.vy *= k; } else b.idle = 0;
          // taken away only once it has really stopped (in the arena: at rest on the dead balls). In the spiral, also after
          // 6 s without breaking a plate (it has settled at the bottom of a turn). Never while it is still bouncing.
          b.slow = sp < (inSpiral ? 70 : 25) ? b.slow + DT : 0;
          if (!inSpiral && b.slow > 0.6) { this.retire("spike"); continue; }   // at rest on the pile: it stays there, grey, like the others
          if ((inSpiral && b.slow > 0.2) || b.idle > 6 || b.age > 45 || b.y > H_ + 40) { this.retire("fade"); continue; }
        }
        if (this.finaleT !== null) {
          const q = this.t - this.finaleT, want = Math.min(P.spFinale, Math.floor(P.spFinale * Math.max(0, Math.min(1, (q - 0.08) / EMIT))));
          while (this.exploded === null && this.spawned < want) {   // out of the gold ball, in every direction
            // born at the gold ball, at the end of the corridor, in one of two lanes: they stream out along the spiral
            const r = this.rand, k = this.spawned;
            this.fballs.push({ path: true, p: 0, lane: (k % 2 ? 1 : -1) * (0.45 + 0.15 * r()), ph0: r() * TAU_, x: G.C.x, y: G.C.y, vx: 0, vy: 0, col: Math.floor(r() * 3), born: this.t });
            this.spawned++; if (this.t - (this.lastPop ?? -1) > 0.03) { this.lastPop = this.t; this.snd("pop"); }
          }
          if (this.exploded === null) this.stepFinale(h);
          if (q >= BURST && this.exploded === null) {   // the explosion: everything flies away from the middle of the shape
            this.exploded = this.t; this.snd("finale");
            const r = this.rand, cx = W_ / 2, cy = 1000;
            for (const o of [...this.fballs, ...this.dead]) { const a = Math.atan2(o.y - cy, o.x - cx) + (r() - 0.5) * 0.5, v = 900 + r() * 1700; o.x0 = o.x; o.y0 = o.y; o.ux = Math.cos(a) * v + (o.vx || 0) * 0.3; o.uy = Math.sin(a) * v + (o.vy || 0) * 0.3; }
            this.burst(G.C.x, G.C.y, 80, "gold", 1400, 0.7);
            // every wall breaks into small pieces (about 1000), flying away from the middle of their part, spinning, falling
            this.shards = [];
            const cut = (pts, step, cx0, cy0) => {   // one piece every « step » px along the line
              let left = step * r();
              for (let i = 1; i < pts.length; i++) {
                const a = pts[i - 1], b2 = pts[i], seg = Math.hypot(b2.x - a.x, b2.y - a.y), ang = Math.atan2(b2.y - a.y, b2.x - a.x);
                let d = left;
                for (; d < seg; d += step) {
                  const x = a.x + (b2.x - a.x) * d / seg, y = a.y + (b2.y - a.y) * d / seg, out = Math.atan2(y - cy0, x - cx0) + (r() - 0.5) * 1.4, v = 250 + r() * 1300;
                  this.shards.push({ x, y, a: ang, len: step * (0.7 + 0.6 * r()), vx: Math.cos(out) * v, vy: Math.sin(out) * v - 300, spin: (r() - 0.5) * 30, kind: 0 });
                }
                left = d - seg;
              }
            };
            const arc = G.line1.slice(0, G.arcN), spiral = G.line1.slice(G.arcN);
            cut(arc, 5, G.Ca.x, G.Ca.y); cut(spiral, 7, G.C.x, G.C.y);
            cut([arc[arc.length - 1], spiral[0]], 6, W_ / 2, 1000); cut(G.line2, 6, W_ / 2, 1000);   // the two walls of the tube
            for (const a of G.spikes) { const x = G.Ca.x + (G.R - 10) * Math.cos(a), y = G.Ca.y + (G.R - 10) * Math.sin(a), out = a + (r() - 0.5) * 1.2, v = 300 + r() * 1100;
              this.shards.push({ x, y, a: a + Math.PI / 2, len: 22, vx: Math.cos(out) * v, vy: Math.sin(out) * v - 300, spin: (r() - 0.5) * 30, kind: 1, i: G.spikes.indexOf(a) }); }
            for (const o of this.fballs) this.burst(o.x, o.y, 2, o.col, 500, 0.7);   // and every ball turns to dust
            for (const d of this.dead) this.burst(d.x, d.y, 3, "dead", 500, 0.7);
          }
        }
      }
      const fd = this.ts / FPS_;
      for (const p of this.parts) { p.age += fd; p.vy += (p.g ?? 900) * fd; p.vx *= 0.985; p.x += p.vx * fd; p.y += p.vy * fd; }
      this.parts = this.parts.filter(p => p.age < p.life);
      this.dead = this.dead.filter(d => d.fade === null || this.t - d.fade < 0.6);
      this.gone = this.gone.filter(g => this.t - g.t < (g.evap ? 0.7 : 0.35));
      if (this.ball) { const tr = this.ball.trail; tr.push(this.ball.x, this.ball.y); if (tr.length > 20) tr.splice(0, 2); }
      const c = this.count(); this.shown = this.shown < c ? Math.min(c, this.shown + Math.max(1, Math.ceil((c - this.shown) * 0.25))) : c;
      this.frame++; this.vt = this.t;
      if ((this.finaleT !== null && this.t >= this.finaleT + P.spTail) || this.t >= 200) { this.done = true; this.endT = this.t; }
    }
    stepFinale(DT) {
      const P = this.P, G = this.G, R = P.spBall * 0.9, fb = this.fballs, h = new Map(), CS = 32, half = G.pitch / 2 - R - 3;
      for (let i = 0; i < fb.length; i++) {
        const b = fb[i];
        if (b.path) {   // in the spiral and the tube: they follow the stream, in their lane, with a little wave
          b.p += STREAM * DT; const u = half * Math.min(1, b.p / 60) * Math.max(-1, Math.min(1, b.lane + 0.25 * Math.sin(b.ph0 + b.p / 45)));   // one point at the gold ball, two lanes soon after
          if (b.p < G.pathL) {
            let lo = 0, hi = G.pathS.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (G.pathS[m] < b.p) lo = m; else hi = m; }
            const A0 = G.path[lo], A1 = G.path[hi], f = (b.p - G.pathS[lo]) / (G.pathS[hi] - G.pathS[lo]), dx = A1[0] - A0[0], dy = A1[1] - A0[1], l = Math.hypot(dx, dy) || 1;
            b.x = A0[0] + dx * f - dy / l * u; b.y = A0[1] + dy * f + dx / l * u;
          } else {   // out of the tube: free in the arena, no gravity, they bounce everywhere
            b.path = false; const r = this.rand, a = -Math.PI / 2 + (r() - 0.5) * 0.8, v = 1900 + r() * 500;
            b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.px = b.x; b.py = b.y;
          }
          continue;
        }
        b.px = b.x; b.py = b.y; b.x += b.vx * DT; b.y += b.vy * DT;
        const k = (Math.floor(b.x / CS) * 4093) ^ Math.floor(b.y / CS); let l = h.get(k); if (!l) h.set(k, l = []); l.push(i);
      }
      const m = 2 * R;
      for (let i = 0; i < fb.length; i++) {
        const a = fb[i]; if (a.path) continue; const gx = Math.floor(a.x / CS), gy = Math.floor(a.y / CS);
        for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
          const l = h.get(((gx + ox) * 4093) ^ (gy + oy)); if (!l) continue;
          for (const j of l) {
            if (j <= i) continue; const c = fb[j];
            let dx = c.x - a.x, dy = c.y - a.y; const d = Math.hypot(dx, dy);
            if (d >= m || d < 1e-6) continue; dx /= d; dy /= d; const o = (m - d) / 2;
            a.x -= dx * o; a.y -= dy * o; c.x += dx * o; c.y += dy * o;
            const rv = (c.vx - a.vx) * dx + (c.vy - a.vy) * dy;
            if (rv < 0) { a.vx += dx * rv; a.vy += dy * rv; c.vx -= dx * rv; c.vy -= dy * rv; }
          }
        }
      }
      for (const b of fb) {
        if (b.path) continue;
        for (const d of this.dead) { if (d.fade !== null) continue; let ex = b.x - d.x, ey = b.y - d.y; const de = Math.hypot(ex, ey), mm = R + P.spBall; if (de < mm && de > 1e-6) { ex /= de; ey /= de; b.x = d.x + ex * mm; b.y = d.y + ey * mm; const vn = b.vx * ex + b.vy * ey; if (vn < 0) { b.vx -= 2 * vn * ex; b.vy -= 2 * vn * ey; } } }
        this.noCross(b); this.collide(b, R, false);   // the walls last: nothing may push a ball through them
        {   // and a last guard: a ball of the end is always inside the ring, the tube or the spiral; if not, it goes back
          const inRing = Math.hypot(b.x - G.Ca.x, b.y - G.Ca.y) < G.R - R * 0.5, inTube = b.x > G.xl && b.x < G.xr && b.y > G.Ca.y && b.y < G.C.y, inSp = Math.hypot(b.x - G.C.x, b.y - G.C.y) < G.A - R * 0.5;
          if (!inRing && !inTube && !inSp) { b.x = b.px; b.y = b.py; b.vx = -b.vx; b.vy = -b.vy; }
        }
        if (b.y > G.yl + 30 && b.y < G.C.y && b.x > G.xl && b.x < G.xr) { b.vy -= 4000 * DT; }   // in the tube: pushed back up into the ring by the stream behind it
        const sp = Math.hypot(b.vx, b.vy); if (sp < 1200) { const k = 1200 / Math.max(sp, 1); b.vx *= k; b.vy *= k; } else if (sp > 2600) { b.vx *= 2600 / sp; b.vy *= 2600 / sp; }
      }
    }
  }
  const CORE = { SpiralSim, layout, SIM_DEF, setBurst: v => { BURST = v; } };
  if (typeof document === "undefined") { if (typeof module !== "undefined") module.exports = CORE; return; }   // tests in Node
  window.SLSpiralCore = CORE;
  if (typeof Renderer === "undefined") return;   // a page without the engine

  /* ---- its settings: real inputs kept in the page, like bounce.js */
  const $ = id => document.getElementById(id);
  const KEY = "sl-spiral";
  const DEF = { spLen: "60", spBallCol: "#3ec8ff", spVol: 0.9, spCount: true, spLabel: "BALLS", spMelody: "elise", spBall: 30, spMusBounce: true, spMusPause: true, spMusRun: true, spMusEnd: true };
  const hold = $("slHold");
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  let on = false;
  const changed = id => { try { localStorage.setItem(KEY, JSON.stringify(values())); } catch {} if (on) onParamsChanged(id); };
  const mk = (id, type, extra) => { const e = document.createElement("input"); e.type = type; e.id = id; Object.assign(e, extra || {}); hold.append(e); return e; };
  { const e = mk("spLen", "hidden"); e.value = saved.spLen || DEF.spLen; e.addEventListener("change", () => changed("spLen")); }
  { const e = mk("spBallCol", "color"); e.value = saved.spBallCol || DEF.spBallCol; e.addEventListener("input", () => changed("spBallCol")); }
  { const e = mk("spVol", "range", { min: 0, max: 1.5, step: 0.05 }); e.value = saved.spVol ?? DEF.spVol; const o = document.createElement("output"); o.id = "o_spVol";
    const show = () => { o.textContent = Math.round(+e.value * 100) + " %"; }; show(); hold.append(o); e.addEventListener("input", () => { show(); changed("spVol"); }); }
  { const e = mk("spCount", "checkbox"); e.checked = saved.spCount ?? DEF.spCount; e.addEventListener("change", () => changed("spCount")); }
  { const e = mk("spBall", "range", { min: 18, max: 34, step: 1 }); e.value = saved.spBall ?? DEF.spBall; const o = document.createElement("output"); o.id = "o_spBall";
    const show = () => { o.textContent = e.value + " px"; }; show(); hold.append(o); e.addEventListener("input", show); e.addEventListener("change", () => changed("spBall")); }
  for (const id of ["spMusBounce", "spMusPause", "spMusRun", "spMusEnd"]) { const e = mk(id, "checkbox"); e.checked = saved[id] ?? DEF[id]; e.addEventListener("change", () => changed(id)); }
  { const e = document.createElement("select"); e.id = "spMelody";
    for (const [v, l] of [["elise", "Für Elise (Beethoven)"], ["joy", "Ode to Joy (Beethoven)"], ["twinkle", "Twinkle Twinkle Little Star"], ["king", "In the Hall of the Mountain King (Grieg)"], ["scale", "A scale going up and down"]]) { const o = document.createElement("option"); o.value = v; o.textContent = l; e.append(o); }
    e.value = saved.spMelody || DEF.spMelody; e.addEventListener("change", () => changed("spMelody")); hold.append(e); }
  { const box = document.createElement("div"); box.id = "spMusicBox"; box.className = "sl-music";
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "audio/*"; inp.id = "spMusicFile";
    const name = document.createElement("span"); name.className = "sl-hint"; name.id = "spMusicName"; name.textContent = "No song: the melody below plays.";
    const clear = document.createElement("button"); clear.type = "button"; clear.className = "sl-btn"; clear.textContent = "Remove"; clear.hidden = true;
    inp.addEventListener("change", async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      name.textContent = "Reading " + f.name + "…";
      try {
        const ab = await f.arrayBuffer(), ctx = new OfflineAudioContext(1, 1, SR0), dec = await ctx.decodeAudioData(ab);
        const mono = new Float32Array(dec.length); for (let c = 0; c < dec.numberOfChannels; c++) { const d = dec.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i] / dec.numberOfChannels; }
        let peak = 0; for (let i = 0; i < mono.length; i++) peak = Math.max(peak, Math.abs(mono[i])); if (peak > 0) for (let i = 0; i < mono.length; i++) mono[i] *= 0.9 / peak;
        userMusic = mono; userMusicName = f.name; document.getElementById("spMusicBox").showStart(dec.duration); name.textContent = f.name + " (" + Math.round(dec.duration) + " s): every bounce plays it on from where it stopped."; clear.hidden = false; changed("spMusic");
      } catch { name.textContent = "This file could not be read. Try an MP3, M4A or WAV."; }
      inp.value = "";
    });
    clear.addEventListener("click", () => { userMusic = null; userMusicName = ""; name.textContent = "No song: the melody below plays."; clear.hidden = true; startRow.hidden = true; changed("spMusic"); });
    // where the song starts (seconds)
    const startRow = document.createElement("div"); startRow.className = "row"; startRow.hidden = true;
    const lab = document.createElement("label"); lab.textContent = "Start the song at"; lab.htmlFor = "spMusicStart";
    const st = document.createElement("input"); st.type = "range"; st.id = "spMusicStart"; st.min = 0; st.max = 60; st.step = 0.5; st.value = 0;
    const so = document.createElement("output"); const showSt = () => { const v = +st.value; so.textContent = Math.floor(v / 60) + ":" + String(Math.floor(v % 60)).padStart(2, "0") + (v % 1 ? ".5" : ""); }; showSt();
    st.addEventListener("input", showSt); st.addEventListener("change", () => changed("spMusicStart"));
    startRow.append(lab, so, st);
    box.append(inp, name, clear, startRow); hold.append(box);
    box.showStart = dur => { st.max = Math.max(0.5, Math.floor(dur * 2) / 2 - 1); st.value = 0; showSt(); startRow.hidden = false; }; }
  function values() { return { spMusic: userMusicName, spMusicStart: userMusic ? +$("spMusicStart").value : 0, spLen: $("spLen").value, spBallCol: $("spBallCol").value, spVol: +$("spVol").value, spCount: $("spCount").checked, spMelody: $("spMelody").value, spBall: +$("spBall").value, spMusBounce: $("spMusBounce").checked, spMusPause: $("spMusPause").checked, spMusRun: $("spMusRun").checked, spMusEnd: $("spMusEnd").checked }; }
  function reset() {
    $("spLen").value = DEF.spLen; $("spBallCol").value = DEF.spBallCol; $("spVol").value = DEF.spVol; $("o_spVol").textContent = Math.round(DEF.spVol * 100) + " %"; $("spCount").checked = DEF.spCount; $("spMelody").value = DEF.spMelody;
    $("spBall").value = DEF.spBall; $("o_spBall").textContent = DEF.spBall + " px"; for (const id of ["spMusBounce", "spMusPause", "spMusRun", "spMusEnd"]) $(id).checked = DEF[id];
    try { localStorage.setItem(KEY, JSON.stringify(values())); } catch {}
  }
  // the seed of the page picks one of the seeds known to give the chosen length
  const gameSeed = P => P.seed;   // the length is scripted (spLen): any seed gives it

  /* ---- sound: short synthesised samples, the same for the preview and the export */
  const SR0 = 48000;
  let nz = 12345; const noise = () => { nz = (nz * 1103515245 + 12345) & 0x7fffffff; return nz / 0x3fffffff - 1; };
  const synth = (dur, f) => { const n = Math.round(dur * SR0), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f(i / SR0); return a; };
  const SND = {
    plate: [0, 1, 2, 3, 4, 5].map(k => { const f0 = 1900 + k * 260; let lp = 0; return synth(0.06, t => { lp += (noise() - lp) * 0.45; return (Math.sin(TAU_ * f0 * t) * 0.5 + lp * 0.5) * Math.exp(-t * 80) * Math.min(1, t / 0.002); }); }),
    bounce: [synth(0.08, t => Math.sin(TAU_ * 880 * t) * Math.exp(-t * 55) * 0.5 * Math.min(1, t / 0.002))],
    tock: [synth(0.12, t => (Math.sin(TAU_ * 1760 * t) + 0.5 * Math.sin(TAU_ * 2640 * t)) * Math.exp(-t * 40) * 0.35 * Math.min(1, t / 0.002))],
    // on the spikes: a low, muffled thud (a falling sine and a little dark noise, no crack)
    // on the spikes: a deep, muffled thud (a low falling sine and very dark noise)
    spike: [(() => { let lp = 0, lp2 = 0; return synth(0.32, t => { lp += (noise() - lp) * 0.012; lp2 += (lp - lp2) * 0.05; return (Math.sin(TAU_ * (68 - 30 * t) * t) * Math.exp(-t * 13) * 1.1 + lp2 * 9 * Math.exp(-t * 30)) * Math.min(1, t / 0.003); }); })()],
    // the plates of the winning run: a pluck that climbs a pentatonic scale over three octaves, from the first plate to the last
    pnote: Array.from({ length: 16 }, (_, deg) => { const f = 262 * Math.pow(2, ([0, 2, 4, 7, 9][deg % 5] + 12 * Math.floor(deg / 5)) / 12);
      return synth(0.22, t => (Math.sin(TAU_ * f * t) + 0.4 * Math.sin(TAU_ * 2 * f * t) + 0.15 * Math.sin(TAU_ * 3 * f * t)) * Math.exp(-t * 18) * Math.min(1, t / 0.002) * 0.4); }),
    // the melody: a pentatonic scale, two octaves up and back down; a soft bell-like tone (sine + a quiet octave)
    note: Array.from({ length: 11 }, (_, deg) => { const f = 330 * Math.pow(2, ([0, 2, 4, 7, 9][deg % 5] + 12 * Math.floor(deg / 5)) / 12);
      return synth(0.7, t => (Math.sin(TAU_ * f * t) + 0.25 * Math.sin(TAU_ * 2 * f * t)) * Math.exp(-t * 6) * Math.min(1, t / 0.004) * 0.45); }),
    fade: [(() => { let lp = 0; return synth(0.5, t => { lp += (noise() - lp) * (0.06 + 0.25 * Math.exp(-t * 6)); return lp * Math.sin(Math.PI * t / 0.5) * 1.5; }); })()],
    spawn: [synth(0.16, t => Math.sin(TAU_ * (520 + 1400 * t) * t) * Math.sin(Math.PI * t / 0.16) * 0.35)],
    pop: [0, 1, 2].map(k => synth(0.06, t => Math.sin(TAU_ * (600 + k * 200 + 3000 * t) * t) * Math.exp(-t * 60) * 0.5 * Math.min(1, t / 0.002))),
    finale: [synth(1.6, t => (Math.sin(TAU_ * (70 - 20 * t) * t) + noise() * 0.6 * Math.exp(-t * 3)) * Math.exp(-t * 2.2) * Math.min(1, t / 0.004))],
  };
  const GAIN = { pnote: 0.75, note: 0.8, plate: 0.45, bounce: 0.3, tock: 0.45, spike: 0.85, fade: 0.3, spawn: 0.5, pop: 0.4, finale: 1 };
  const degree = n => { const m = (n - 1) % 20; return m <= 10 ? m : 20 - m; };   // the n-th note: up the scale, then down
  // public-domain tunes (MIDI note numbers), played by our own synthesised bell: free of rights. One note per bounce.
  const MELODIES = {
    elise: [76, 75, 76, 75, 76, 71, 74, 72, 69, 60, 64, 69, 71, 64, 68, 71, 72, 64, 76, 75, 76, 75, 76, 71, 74, 72, 69, 60, 64, 69, 71, 64, 72, 71, 69],   // Beethoven, Für Elise
    joy: [76, 76, 77, 79, 79, 77, 76, 74, 72, 72, 74, 76, 76, 74, 74, 76, 76, 77, 79, 79, 77, 76, 74, 72, 72, 74, 76, 74, 72, 72],   // Beethoven, Ode to Joy
    twinkle: [72, 72, 79, 79, 81, 81, 79, 77, 77, 76, 76, 74, 74, 72, 79, 79, 77, 77, 76, 76, 74, 79, 79, 77, 77, 76, 76, 74],   // Twinkle Twinkle Little Star
    king: [71, 73, 74, 76, 78, 74, 78, 77, 73, 77, 76, 72, 76, 71, 73, 74, 76, 78, 74, 78, 83, 81, 78, 74, 78, 81],   // Grieg, In the Hall of the Mountain King
  };
  const noteCache = new Map();
  let userMusic = null, userMusicName = "";   // the person's own song, decoded to mono 48 kHz (kept for this visit only)
  const SLICE = 0.1;   // seconds of the song played by each bounce
  function musicSlice(n) {
    const len = Math.round(SLICE * SR0), total = userMusic.length, start = ((n - 1) * len) % Math.max(1, total - len), out = new Float32Array(len), fade = Math.round(0.004 * SR0);
    for (let i = 0; i < len; i++) out[i] = (userMusic[start + i] || 0) * Math.min(1, i / fade, (len - 1 - i) / fade);
    return out;
  }
  function noteBuf(P, n) {
    if (userMusic && P.spMusic) return musicSlice(n);
    const mel = MELODIES[P.spMelody]; if (!mel) return SND.note[degree(n)];   // « scale »: the old pentatonic scale
    const m = mel[(n - 1) % mel.length];
    if (!noteCache.has(m)) { const f = 440 * Math.pow(2, (m - 69) / 12); noteCache.set(m, synth(0.7, t => (Math.sin(TAU_ * f * t) + 0.25 * Math.sin(TAU_ * 2 * f * t)) * Math.exp(-t * 6) * Math.min(1, t / 0.004) * 0.45)); }
    return noteCache.get(m);
  }
  const pdeg = v => Math.min(15, Math.floor(v * 16));
  const pick = (e, i, P) => { if (e.type === "note") return noteBuf(P, e.v); if (e.type === "pnote") return SND.pnote[pdeg(e.v)]; const l = SND[e.type]; return l ? l[i % l.length] : null; };
  const evGain = (e, P) => GAIN[e.type] * P.spVol * (e.type === "bounce" || e.type === "tock" ? Math.min(1, e.v / 900) : 1);
  function mixSpiral(sim, sr) {
    const P = sim.P, n = Math.ceil(sim.endT * sr), L = new Float32Array(n); let last = -1, i = 0;
    const spikes = sim.sfx.filter(e => e.type === "spike").map(e => e.t), song = userMusic && P.spMusic ? userMusic : null;
    if (song) {   // the song: it plays from each bounce to the top of the bounce (and the whole way through the spiral), going on from where it stopped
      const mus = sim.sfx.filter(e => e.type === "mus").sort((a, b) => a.t - b.t), step = SR0 / sr, fin = Math.round(0.004 * sr), fout = Math.round(0.003 * sr);
      let cur = Math.round((+P.spMusicStart || 0) * SR0), on = null;   // from the moment chosen in the song
      const play = (t0, t1) => {
        const o = Math.round(t0 * sr), len = Math.min(n, Math.round(t1 * sr)) - o;
        for (let j = 0; j < len; j++) { const k = Math.floor(cur + j * step) % song.length; L[o + j] += song[k] * 0.8 * P.spVol * Math.min(1, j / fin, (len - 1 - j) / fout); }
        cur += Math.max(0, len) * step;
      };
      for (const e of mus) { if (e.v && on === null) on = e.t; else if (!e.v && on !== null) { play(on, e.t); on = null; } }
      if (on !== null) play(on, sim.endT);
    }
    for (const e of sim.sfx) {
      if (song && e.type === "note") continue;   // with a song of one's own, the bounces play the song instead of notes
      if (e.type === "plate") { if (e.t - last < 0.022) continue; last = e.t; }
      const s = pick(e, i++, P); if (!s) continue;
      const g = evGain(e, P), o = Math.round(e.t * sr), step = SR0 / sr;
      // the music (or the melody) stops dead when a ball hits a spike: the note is cut there (with a 3 ms fade, no click)
      let cut = n; if (e.type === "note") { const sp = spikes.find(x => x > e.t); if (sp !== undefined) cut = Math.round(sp * sr); }
      const fade = Math.round(0.003 * sr);
      for (let j = 0; o + j < n; j++) { const k = Math.floor(j * step); if (k >= s.length || o + j >= cut + fade) break; L[o + j] += s[k] * g * (o + j < cut ? 1 : 1 - (o + j - cut) / fade); }
    }
    for (let j = 0; j < n; j++) L[j] = Math.tanh(L[j] * 1.2) * 0.9;
    return L;
  }
  let bufs = null, liveI = 0;
  let liveOwner = null;   // the simulation whose song is playing now
  function stopLive() {
    const s0 = liveOwner, m = s0 && s0.liveMus; liveOwner = null; if (!m) return;
    try { const now = audioCtx.currentTime; m.g.gain.cancelScheduledValues(now); m.g.gain.setValueAtTime(m.g.gain.value, now); m.g.gain.linearRampToValueAtTime(0, now + 0.01); m.src.stop(now + 0.02); s0.musCur = (s0.musCur || 0) + (now - m.at); } catch {}
    s0.liveMus = null;
  }
  function live(sim) {
    if (liveOwner && liveOwner !== sim) stopLive();   // another video (started again, another seed): its song stops
    if (sim.done) { stopLive(); return; }
    const from = sim.heard || 0; sim.heard = sim.sfx.length;
    if (muted || !audioCtx) return;
    if (!bufs || bufs.ctx !== audioCtx) { bufs = { ctx: audioCtx }; for (const k in SND) bufs[k] = SND[k].map(a => { const b = audioCtx.createBuffer(1, a.length, SR0); b.copyToChannel(a, 0); return b; }); }
    const song = userMusic && sim.P.spMusic;
    if (song && (!bufs.song || bufs.songOf !== userMusic)) { bufs.song = audioCtx.createBuffer(1, userMusic.length, SR0); bufs.song.copyToChannel(userMusic, 0); bufs.songOf = userMusic; }
    for (let i = from; i < sim.sfx.length; i++) {
      const e = sim.sfx[i];
      if (e.type === "mus" && song) {   // the song: start where it stopped; stop (possibly a moment later) and remember where
        const now = audioCtx.currentTime;
        if (e.v) { if (!sim.liveMus && sim.t - e.t < 0.12) { const src = audioCtx.createBufferSource(), g = audioCtx.createGain(); src.buffer = bufs.song; g.gain.value = 0.8 * sim.P.spVol; src.connect(g).connect(audioCtx.destination); if (sim.musCur === undefined) sim.musCur = +sim.P.spMusicStart || 0; src.start(now, sim.musCur % bufs.song.duration); sim.liveMus = { src, g, at: now }; liveOwner = sim; } }
        else if (sim.liveMus) { const m = sim.liveMus, stop = now + Math.max(0, e.t - sim.t); try { m.g.gain.setValueAtTime(m.g.gain.value, stop); m.g.gain.linearRampToValueAtTime(0, stop + 0.003); m.src.stop(stop + 0.01); } catch {} sim.musCur = (sim.musCur || 0) + (stop - m.at); sim.liveMus = null; }
        continue;
      }
      if (song && e.type === "note") continue;
      if (sim.t - e.t > 0.12) continue;
      if (e.type === "spike" && bufs.lastNote) { try { const nw = audioCtx.currentTime; bufs.lastNote.gain.cancelScheduledValues(nw); bufs.lastNote.gain.setValueAtTime(bufs.lastNote.gain.value, nw); bufs.lastNote.gain.linearRampToValueAtTime(0, nw + 0.003); } catch {} bufs.lastNote = null; }   // the music stops dead
      if (e.type === "plate") { if (e.t - (sim.lastPlateHeard || -1) < 0.03) continue; sim.lastPlateHeard = e.t; }
      const l = bufs[e.type]; if (!l) continue;
      let buf;
      if (e.type === "note") { const a = noteBuf(sim.P, e.v); if (!bufs.notes) bufs.notes = new Map(); buf = bufs.notes.get(a); if (!buf) { buf = audioCtx.createBuffer(1, a.length, SR0); buf.copyToChannel(a, 0); if (!(userMusic && sim.P.spMusic)) bufs.notes.set(a, buf); } }
      else buf = e.type === "pnote" ? l[pdeg(e.v)] : l[liveI++ % l.length];
      const src = audioCtx.createBufferSource(), g = audioCtx.createGain(); src.buffer = buf; g.gain.value = evGain(e, sim.P) * 0.8;
      src.connect(g).connect(audioCtx.destination); src.start();
      if (e.type === "note") bufs.lastNote = g;
    }
  }

  /* ---- drawing */
  const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
  const mixHex = (h, to, k) => { const a = hexRgb(h), c = to === "w" ? [255, 255, 255] : [0, 0, 0]; return "rgb(" + a.map((v, i) => Math.round(v + (c[i] - v) * k)).join(",") + ")"; };
  function sprite(col, r, glow) {   // a glossy sphere: light from the upper left, a sharp highlight, a rim of light, a soft glow
    const pad = glow ? r * 0.9 : 3, S = Math.ceil((r + pad) * 2), c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d"), m = S / 2;
    if (!/^#[0-9a-f]{6}$/i.test(col)) col = "#ffffff";
    if (glow) { const gl = g.createRadialGradient(m, m, r * 0.8, m, m, r + pad); gl.addColorStop(0, col + "66"); gl.addColorStop(1, col + "00"); g.fillStyle = gl; g.fillRect(0, 0, S, S); }
    const body = g.createRadialGradient(m - r * 0.35, m - r * 0.4, r * 0.05, m, m, r);
    body.addColorStop(0, mixHex(col, "w", 0.55)); body.addColorStop(0.35, col); body.addColorStop(0.8, mixHex(col, "k", 0.35)); body.addColorStop(1, mixHex(col, "k", 0.6));
    g.fillStyle = body; g.beginPath(); g.arc(m, m, r, 0, TAU_); g.fill();
    g.save(); g.beginPath(); g.arc(m, m, r, 0, TAU_); g.clip();   // light bouncing back on the lower right edge
    const rim = g.createRadialGradient(m + r * 0.45, m + r * 0.5, r * 0.1, m + r * 0.45, m + r * 0.5, r * 0.75); rim.addColorStop(0, mixHex(col, "w", 0.35).replace("rgb", "rgba").replace(")", ",.45)")); rim.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rim; g.fillRect(0, 0, S, S); g.restore();
    const hl = g.createRadialGradient(m - r * 0.38, m - r * 0.45, 0, m - r * 0.38, m - r * 0.45, r * 0.55); hl.addColorStop(0, "rgba(255,255,255,.75)"); hl.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = hl; g.beginPath(); g.arc(m, m, r, 0, TAU_); g.fill();
    g.fillStyle = "rgba(255,255,255,.95)"; g.beginPath(); g.ellipse(m - r * 0.38, m - r * 0.45, r * 0.2, r * 0.12, -0.6, 0, TAU_); g.fill();   // the sharp highlight
    g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = Math.max(1, r * 0.06); g.beginPath(); g.arc(m, m, r - g.lineWidth / 2, 0, TAU_); g.stroke();
    return c;
  }
  const three = P => { const c = paletteColors(P), n = c.length; return n >= 3 ? [c[0], c[Math.floor(n / 3)], c[Math.floor(2 * n / 3)]] : [c[0], c[n > 1 ? 1 : 0], c[0]]; };
  function sunSprite(r) {   // the retro sun in the middle of the track: yellow to pink, with dark bands across its lower half
    const pad = r * 0.9, S = Math.ceil((r + pad) * 2), c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d"), m = S / 2;
    const gl = g.createRadialGradient(m, m, r * 0.8, m, m, r + pad); gl.addColorStop(0, "rgba(255,140,60,.55)"); gl.addColorStop(1, "rgba(255,80,120,0)"); g.fillStyle = gl; g.fillRect(0, 0, S, S);
    g.save(); g.beginPath(); g.arc(m, m, r, 0, TAU_); g.clip();
    const lg = g.createLinearGradient(0, m - r, 0, m + r); lg.addColorStop(0, "#ffe259"); lg.addColorStop(0.55, "#ff8a3d"); lg.addColorStop(1, "#ff3d7f"); g.fillStyle = lg; g.fillRect(0, 0, S, S);
    g.fillStyle = "#14051f"; for (let i = 0; i < 5; i++) { const y = m + r * (0.12 + i * 0.19), h = r * (0.04 + i * 0.025); g.fillRect(m - r, y, 2 * r, h); }
    g.restore(); return c;
  }
  const toHex = c => { if (/^#[0-9a-f]{6}$/i.test(c)) return c; const m = /hsla?\(([\d.]+)[ ,]+([\d.]+)%[ ,]+([\d.]+)%/i.exec(c || ""); return m ? hslHex(+m[1], +m[2], +m[3]) : "#ffffff"; };
  // one palette for everything: the spikes of the ring, the teeth, the balls (the colour of a ball = its place in the palette)
  const colOf = (S, c) => typeof c === "number" ? S.cols[c] : c === "gold" ? "#ffb347" : c === "dead" ? "#8f93a3" : c === "ball" ? "#ffffff" : typeof c === "string" && c[0] === "p" ? S.pal[+c.slice(1) % S.pal.length] : c;
  function prep(rd, sim) {
    const P = sim.P, key = [P.palette, P.monoColor, P.ringColor, P.bgColor, P.spSpikes, P.spBall].join("|");
    if (rd.spKey === key) return; rd.spKey = key;
    const G = sim.G, cols = three(P).map(toHex), S = rd.spS = {};
    S.cols = cols; S.pal = paletteColors(P).map(toHex); S.sDead = sprite("#8f93a3", P.spBall, false); S.sSun = sunSprite(G.goldR); S.balls = new Map();
    S.sCols = cols.map(c => sprite(c, P.spBall * 0.9, false));
    // the ring, the tube and the spiral never move: drawn once, in the track colour, with its glow, into a layer of its own
    const c = S.walls = document.createElement("canvas"); c.width = W_; c.height = H_; const g = c.getContext("2d");
    const path = new Path2D(), track = [G.line1, G.line2];
    for (const line of track) { path.moveTo(line[0].x, line[0].y); for (let i = 1; i < line.length; i++) path.lineTo(line[i].x, line[i].y); }
    g.lineJoin = g.lineCap = "round";
    g.strokeStyle = P.ringColor; g.shadowColor = P.ringColor; g.shadowBlur = 22; g.lineWidth = 7; g.stroke(path); g.shadowBlur = 10; g.stroke(path);
    g.shadowBlur = 0; g.strokeStyle = "#0b0b14"; g.lineWidth = 2.4; g.stroke(path);   // a double line, as in the reference
  }
  const ballSpr = (S, col, r) => { let s = S.balls.get(col); if (!s) { s = sprite(col, r, true); S.balls.set(col, s); } return s; };
  function tooth(path, G, a0, a1, outer, depth) {   // one tooth: its base along a wall of the corridor, its tip towards the middle
    const C = G.C, am = (a0 + a1) / 2, w = r => outer ? G.r(r) - 2 : G.r(r) - G.pitch + 2, tip = outer ? G.r(am) - 2 - depth : G.r(am) - G.pitch + 2 + depth;
    path.moveTo(C.x + w(a0) * Math.cos(a0), C.y + w(a0) * Math.sin(a0)); path.lineTo(C.x + tip * Math.cos(am), C.y + tip * Math.sin(am)); path.lineTo(C.x + w(a1) * Math.cos(a1), C.y + w(a1) * Math.sin(a1)); path.closePath();
  }
  const mulb = seed => rng(seed * 2654435761 + 7);
  const spr = (g, s, x, y, k) => { if (k === undefined || k === 1) g.drawImage(s, x - s.width / 2, y - s.height / 2); else { const w = s.width * k; g.drawImage(s, x - w / 2, y - w / 2, w, w); } };
  const hue = (a, t) => (a * 180 / Math.PI + t * 50) % 360;   // the rainbow of the ring, turning slowly
  function drawSpiral(rd, sim) {
    prep(rd, sim);
    const g = rd.ctx, P = sim.P, G = sim.G, S = rd.spS, t = sim.t, Ca = G.Ca;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.shadowBlur = 0;
    g.fillStyle = P.bgColor; g.fillRect(0, 0, W_, H_);
    g.setTransform(-1, 0, 0, 1, W_, 0);   // the world, mirrored: the opening on the lower left
    // the track: teeth along both walls, in zigzag; a broken tooth shrinks away; a dashed line where the ball has been
    const paths = [new Path2D(), new Path2D(), new Path2D()], depth = G.pitch * 0.36, pl = G.plates;
    for (let k = 0; k < pl.length; k++) {
      const p = pl[k], a0 = p.a0, a1 = k + 1 < pl.length ? pl[k + 1].a1 : p.a1 + (p.a1 - p.a0), outer = k % 2 === 0;
      if (p.alive) { tooth(paths[p.col], G, a0, a1, outer, depth); continue; }
      const q = (t - p.t) / 0.25; if (q >= 1) continue;
      const one = new Path2D(); tooth(one, G, a0, a1, outer, depth * (1 - q)); g.globalAlpha = 1 - q; g.fillStyle = S.cols[p.col]; g.fill(one);
    }
    g.globalAlpha = 1;
    paths.forEach((pa, i) => { g.fillStyle = S.cols[i]; g.fill(pa); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1.2; g.stroke(pa); });
    const exNow = sim.exploded !== null && sim.exploded !== undefined;
    if (!exNow) g.drawImage(S.walls, 0, 0);
    const ex = sim.exploded === null || sim.exploded === undefined ? -1 : t - sim.exploded;
    if (ex < 0) {   // the spikes of the ring, in the colours of the palette, slowly walking round
      const half = (G.sp2 - G.sp1) / P.spSpikes * 0.46, R = G.R - 5, n = S.pal.length, shift = Math.floor(t * 3);
      G.spikes.forEach((a, i) => {
        g.fillStyle = S.pal[(i + shift) % n]; g.beginPath();
        g.moveTo(Ca.x + R * Math.cos(a - half), Ca.y + R * Math.sin(a - half)); g.lineTo(Ca.x + (R - G.spikeH) * Math.cos(a), Ca.y + (R - G.spikeH) * Math.sin(a)); g.lineTo(Ca.x + R * Math.cos(a + half), Ca.y + R * Math.sin(a + half)); g.closePath(); g.fill();
      });
    } else if (sim.shards && ex < 0.8) {   // everything falls apart at once: the walls and the spikes in a thousand pieces
      const walls = new Path2D(), fall = 1400 * ex * ex / 2, k = Math.max(0, 1 - ex / 0.8);
      g.lineCap = "round";
      for (const o of sim.shards) {
        const x = o.x + o.vx * ex, y = o.y + o.vy * ex + fall, a = o.a + o.spin * ex, c = Math.cos(a) * o.len / 2, sn = Math.sin(a) * o.len / 2;
        if (o.kind === 1) { g.globalAlpha = k; g.strokeStyle = S.pal[(o.i || 0) % S.pal.length]; g.lineWidth = 9; g.beginPath(); g.moveTo(x - c, y - sn); g.lineTo(x + c, y + sn); g.stroke(); }
        else { walls.moveTo(x - c, y - sn); walls.lineTo(x + c, y + sn); }
      }
      g.strokeStyle = P.ringColor; g.globalAlpha = 0.35 * k; g.lineWidth = 11; g.stroke(walls); g.globalAlpha = k; g.lineWidth = 4; g.stroke(walls);
      g.globalAlpha = 1;
    }
    // the sun, or its pieces
    const qf = sim.finaleT === null ? -1 : t - sim.finaleT;
    if (sim.finaleT === null) spr(g, S.sSun, G.C.x, G.C.y);
    else if (qf < 0.8 && sim.goldBits) {
      for (const o of sim.goldBits) { g.globalAlpha = Math.max(0, 1 - qf / 0.8); g.fillStyle = o.r > 8 ? "#ff8a3d" : "#ffe259"; g.beginPath(); g.arc(o.x + o.vx * qf, o.y + o.vy * qf + 700 * qf * qf, o.r * (1 - 0.5 * qf / 0.8), 0, TAU_); g.fill(); }
      g.globalAlpha = 1;
    }
    const fly = o => ex < 0 || o.x0 === undefined ? [o.x, o.y] : (g.globalAlpha = Math.max(0, 1 - ex / 0.6), [o.x0 + o.ux * ex, o.y0 + o.uy * ex]);
    for (const d of sim.dead) { const p = fly(d); spr(g, S.sDead, p[0], p[1]); }
    for (const o of sim.fballs) { const p = fly(o); spr(g, S.sCols[o.col], p[0], p[1], Math.min(1, 0.4 + (t - o.born) / 0.1)); }
    g.globalAlpha = 1;
    for (const o of sim.gone) {   // a ball that evaporates swells a little and fades out; the others shrink away
      const q = Math.min(1, (t - o.t) / (o.evap ? 0.7 : 0.35)); g.globalAlpha = Math.pow(1 - q, 1.4); spr(g, ballSpr(S, toHex(colOf(S, o.col || "#ffffff")), P.spBall), o.x, o.y - (o.evap ? 18 * q : 0), o.evap ? 1 + 0.25 * q : 1 - 0.7 * q);
    }
    g.globalAlpha = 1;
    const b = sim.ball;
    if (b) {
      const bc = S.pal[b.ci % S.pal.length], tr = b.trail, n = tr.length / 2; g.fillStyle = bc;
      for (let i = 0; i < n - 1; i++) { g.globalAlpha = (i + 1) / n * 0.35 * (b.recoilAt === undefined ? 1 : Math.max(0, 1 - (t - b.recoilAt) / FADE)); g.beginPath(); g.arc(tr[2 * i], tr[2 * i + 1], P.spBall * (0.4 + 0.55 * (i + 1) / n), 0, TAU_); g.fill(); }
      const fq = b.recoilAt === undefined ? 0 : Math.min(1, (t - b.recoilAt) / FADE);   // evaporating: paler, a little bigger
      g.globalAlpha = Math.pow(1 - fq, 1.3); spr(g, ballSpr(S, bc, P.spBall), b.x, b.y, Math.min(1, (t - b.born) / 0.18) * (1 + 0.22 * fq)); g.globalAlpha = 1;
    }
    for (const p of sim.parts) {
      g.globalAlpha = Math.max(0, 1 - p.age / p.life);
      g.fillStyle = colOf(S, p.col);
      g.fillRect(p.x - p.sz / 2, p.y - p.sz / 2, p.sz, p.sz);
    }
    g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0);   // back to the screen: counters and texts are not mirrored
    g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineJoin = "round";
    if (P.spCount) {   // the tries: at the top, or above the speed when a text sits at the top
      const y0 = !(P.textTop && P.textTop.trim()) ? 150 : 1560;
      g.font = '900 40px "Montserrat", "Arial Black", sans-serif'; g.fillStyle = "#ffc531"; g.fillText("BALLS", W_ / 2, y0);
      g.font = '900 92px "Montserrat", "Arial Black", sans-serif'; g.lineWidth = 10; g.strokeStyle = "rgba(0,0,0,.45)";
      g.strokeText(String(sim.shown), W_ / 2, y0 + 92); g.fillStyle = "#fff"; g.fillText(String(sim.shown), W_ / 2, y0 + 92);
    }
    {   // the speed and the progress, under the spiral (as in the reference)
      const sp = b ? Math.hypot(b.vx, b.vy) : 0, prog = sim.broken / G.plates.length, y = 1700, w = 440;
      g.font = '800 46px "Montserrat", "Arial Black", sans-serif'; g.fillStyle = "#fff"; g.fillText((Math.round(sp / 10) * 10).toLocaleString("en-US") + " px/s", W_ / 2, y);
      g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(W_ / 2 - w / 2, y + 22, w, 10);
      const lg = g.createLinearGradient(W_ / 2 - w / 2, 0, W_ / 2 + w / 2, 0); lg.addColorStop(0, "#ff3d8b"); lg.addColorStop(1, P.ringColor); g.fillStyle = lg; g.fillRect(W_ / 2 - w / 2, y + 22, w * prog, 10);
      g.font = '800 24px "Montserrat", "Arial Black", sans-serif'; g.fillStyle = "rgba(255,255,255,.8)"; g.fillText("PROGRESS " + Math.round(prog * 100) + "%", W_ / 2, y + 66);
    }
    if (sim.finaleT !== null) { const q = (t - sim.finaleT) / 0.35; if (q < 1) { g.globalAlpha = 0.6 * (1 - q); g.fillStyle = "#fff"; g.fillRect(0, 0, W_, H_); g.globalAlpha = 1; } }   // the flash of the sun breaking
    if (ex >= 0 && ex < 0.3) { g.globalAlpha = 0.75 * (1 - ex / 0.3); g.fillStyle = "#fff"; g.fillRect(0, 0, W_, H_); g.globalAlpha = 1; }
    paintTexts(g, { ...P, textPosTop: Math.min(P.textPosTop ?? 17.75, 13), textPosBot: Math.max(P.textPosBot ?? 77.75, 93) });
    if (rd === renderer) { if (playing && !sim.done) live(sim); else stopLive(); }   // paused or over: the song stops
  }

  /* ---- plugging it into the engine */
  const baseParams = getParams, baseMake = makeSim, baseMix = mixAudio, baseDraw = Renderer.prototype.draw;
  window.getParams = function () { const P = baseParams(); return on ? { ...P, ...values(), slSpiral: true, slBounce: false, layers: false, fusion: false, fn: false, br: false, duel: false } : P; };
  window.makeSim = function (P) { return P.slSpiral ? new SpiralSim({ ...P, seed: gameSeed(P) }) : baseMake(P); };
  window.mixAudio = function (sim, sr, pop) { return sim.isSpiral ? mixSpiral(sim, sr) : baseMix(sim, sr, pop); };
  Renderer.prototype.draw = function (sim) { return sim.isSpiral ? drawSpiral(this, sim) : baseDraw.call(this, sim); };
  // the song must never play on: paused, over, another video or another theme (even when no picture is drawn any more)
  setInterval(() => { if (liveOwner && (!playing || !on || liveOwner.done || (typeof sim !== "undefined" && sim !== liveOwner))) { try { stopLive(); } catch {} } }, 250);
  window.SLSpiral = { enable(v) { on = !!v; if (!on && liveOwner) stopLive(); }, reset };
})();
