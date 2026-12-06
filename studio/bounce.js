// Theme 03 "Bounce": one ball in a ring. Every bounce makes it bigger, plays the next note of a scale and
// leaves a string from the wall to the ball. The video ends when the ball fills the ring.
// Loaded after the Atelier engine and plugged into it from the outside (settings, simulation, drawing, sound):
// the engine's own code is not changed.
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const KEY = "sl-bounce";
  const DEF = { bnGrow: 5, bnSpeed: 900, bnGravity: 900, bnBoost: 1.5, bnVol: 0.9, bnStrings: true, bnCount: true, bnScale: "penta" };
  const RANGES = { bnGrow: [2, 14, 0.5], bnSpeed: [400, 1500, 10], bnGravity: [0, 2500, 50], bnBoost: [0, 4, 0.1], bnVol: [0, 1.5, 0.05] };
  const FMT = { bnGrow: v => "+" + v + " px", bnSpeed: v => v, bnGravity: v => v, bnBoost: v => "+" + v.toFixed(1) + " %", bnVol: v => Math.round(v * 100) + " %" };
  const SCALES = { penta: [0, 2, 4, 7, 9], major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  const TAIL = 1.5;
  let on = false;

  /* ---- its settings: real inputs kept in the page, like the engine's own, so the panel can show them */
  const hold = $("slHold");
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const changed = id => { try { localStorage.setItem(KEY, JSON.stringify(values())); } catch {} if (on) onParamsChanged(id); };
  for (const id in RANGES) {
    const [min, max, step] = RANGES[id], inp = document.createElement("input"), out = document.createElement("output");
    inp.type = "range"; inp.id = id; inp.min = min; inp.max = max; inp.step = step; inp.value = saved[id] ?? DEF[id];
    out.id = "o_" + id; out.textContent = FMT[id](+inp.value);
    inp.addEventListener("input", () => { out.textContent = FMT[id](+inp.value); changed(id); });
    hold.append(inp, out);
  }
  for (const id of ["bnStrings", "bnCount"]) {
    const inp = document.createElement("input"); inp.type = "checkbox"; inp.id = id; inp.checked = saved[id] ?? DEF[id];
    inp.addEventListener("change", () => changed(id)); hold.append(inp);
  }
  { const s = document.createElement("select"); s.id = "bnScale";
    for (const [v, l] of [["penta", "Pentatonic (always sounds good)"], ["major", "Major (happy)"], ["minor", "Minor (dark)"]]) { const o = document.createElement("option"); o.value = v; o.textContent = l; s.append(o); }
    s.value = saved.bnScale || DEF.bnScale; s.addEventListener("change", () => changed("bnScale")); hold.append(s); }
  function values() {
    const v = {}; for (const id in RANGES) v[id] = +$(id).value;
    v.bnStrings = $("bnStrings").checked; v.bnCount = $("bnCount").checked; v.bnScale = $("bnScale").value; return v;
  }
  function reset() {
    for (const id in RANGES) { $(id).value = DEF[id]; $("o_" + id).textContent = FMT[id](DEF[id]); }
    $("bnStrings").checked = DEF.bnStrings; $("bnCount").checked = DEF.bnCount; $("bnScale").value = DEF.bnScale;
    try { localStorage.setItem(KEY, JSON.stringify(values())); } catch {}
  }

  /* ---- simulation */
  class BounceSim {
    constructor(P) {
      this.isBounce = true; this.P = P;
      const rng = this.rng = mulberry32((((P.seed >>> 0) || 1) ^ 0x51ed270b) >>> 0);
      this.RR = R; this.r = 16; this.BR = 16;
      const a = rng() * TAU;
      this.x = CX + (rng() - 0.5) * 160; this.y = CY - 140 + (rng() - 0.5) * 100;
      this.vx = Math.cos(a) * P.bnSpeed; this.vy = Math.sin(a) * P.bnSpeed;
      this.hits = []; this.lastHit = -9; this.fullT = null; this.trail = [];
      // fields the engine reads on any simulation
      this.pops = []; this.impacts = []; this.elims = []; this.impactsV = []; this.elimsV = []; this.events = [];
      this.explodeT = null; this.explodeVT = null; this.capT = null; this.cnt = null; this.winner = null; this.firstPop = null;
      this.t = 0; this.vt = 0; this.frame = 0; this.done = false; this.endT = null;
    }
    count() { return this.hits.length; }
    step() {
      if (this.done) return;
      const P = this.P, h = 1 / (FPS * SUB);
      for (let s = 0; s < SUB; s++) {
        this.t += h;
        if (this.fullT !== null) continue;
        this.vy += P.bnGravity * h; this.x += this.vx * h; this.y += this.vy * h;
        const dx = this.x - CX, dy = this.y - CY, d = Math.hypot(dx, dy) || 1e-6, lim = this.RR - this.r;
        if (d < lim) continue;
        const nx = dx / d, ny = dy / d; this.x = CX + nx * lim; this.y = CY + ny * lim;
        const dot = this.vx * nx + this.vy * ny; if (dot <= 0) continue;
        this.vx -= 2 * dot * nx; this.vy -= 2 * dot * ny;
        if (this.t - this.lastHit < 0.02) continue;   // squeezed against the wall: no more than 50 notes a second
        const k = 1 + P.bnBoost / 100; this.vx *= k; this.vy *= k;
        const sp = Math.hypot(this.vx, this.vy), lo = P.bnSpeed * 0.7, hi = 3000;
        if (sp < lo) { this.vx *= lo / sp; this.vy *= lo / sp; } else if (sp > hi) { this.vx *= hi / sp; this.vy *= hi / sp; }
        this.hits.push({ t: this.t, a: Math.atan2(ny, nx) }); this.lastHit = this.t; this.r += P.bnGrow;
        if (this.r >= this.RR - 3) { this.r = this.RR; this.x = CX; this.y = CY; this.fullT = this.t; }
      }
      this.trail.push(this.x, this.y); if (this.trail.length > 28) this.trail.splice(0, 2);
      this.frame++; this.vt = this.t;
      if ((this.fullT !== null && this.t >= this.fullT + TAIL - 1e-9) || this.t >= 150) { this.done = true; this.endT = this.t; }
    }
  }

  /* ---- sound: the n-th bounce plays the n-th note, up two octaves of the scale and back down */
  function noteFreq(P, n) {
    const sc = SCALES[P.bnScale] || SCALES.penta, L = sc.length * 2, m = n % (2 * L), deg = m <= L ? m : 2 * L - m;
    return 196 * Math.pow(2, (sc[deg % sc.length] + 12 * Math.floor(deg / sc.length)) / 12);
  }
  function addTone(L, sr, t0, f, amp, len, decay) {
    const i0 = Math.floor(t0 * sr), n = Math.min(L.length - i0, Math.floor(len * sr)), w = TAU * f / sr;
    for (let i = 0; i < n; i++) { const e = Math.exp(-i / sr * decay) * Math.min(1, i / (0.004 * sr)); L[i0 + i] += (Math.sin(w * i) + 0.3 * Math.sin(2 * w * i)) * amp * e; }
  }
  function mixBounce(sim, sr) {
    const P = sim.P, L = new Float32Array(Math.ceil(sim.endT * sr));
    sim.hits.forEach((h, n) => { addTone(L, sr, h.t, noteFreq(P, n), 0.3 * P.bnVol, 0.6, 7); addTone(L, sr, h.t, 82, 0.22 * P.bnVol, 0.16, 30); });
    if (sim.fullT !== null) for (const m of [1, 1.5, 2, 3]) addTone(L, sr, sim.fullT, 98 * m, 0.3 * P.bnVol, TAIL, 2.2);
    for (let i = 0; i < L.length; i++) L[i] = Math.tanh(L[i]) * 0.95;
    return L;
  }
  function liveTone(f, amp, len, decay) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime, gn = audioCtx.createGain();
    gn.gain.setValueAtTime(0.0001, now); gn.gain.linearRampToValueAtTime(amp, now + 0.004); gn.gain.setTargetAtTime(0, now + 0.004, 1 / decay);
    gn.connect(audioCtx.destination);
    for (const [m, a] of [[1, 1], [2, 0.3]]) { const o = audioCtx.createOscillator(), g2 = audioCtx.createGain(); o.frequency.value = f * m; g2.gain.value = a; o.connect(g2).connect(gn); o.start(now); o.stop(now + len); }
  }
  function live(sim) {
    const P = sim.P, seen = sim.heard || 0;
    for (let n = seen; n < sim.hits.length; n++) if (sim.t - sim.hits[n].t < 0.12) { liveTone(noteFreq(P, n), 0.3 * P.bnVol, 0.6, 7); liveTone(82, 0.22 * P.bnVol, 0.16, 30); }
    sim.heard = sim.hits.length;
    if (sim.fullT !== null && !sim.finHeard) { sim.finHeard = true; if (sim.t - sim.fullT < 0.2) for (const m of [1, 1.5, 2, 3]) liveTone(98 * m, 0.3 * P.bnVol, TAIL, 2.2); }
  }

  /* ---- drawing */
  function drawBounce(rd, sim) {
    const g = rd.ctx, P = sim.P, t = sim.t, n = sim.hits.length, RR = sim.RR;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.shadowBlur = 0;
    g.fillStyle = P.bgColor; g.fillRect(0, 0, W, H);
    const key = P.palette + "|" + P.monoColor; if (rd.bnKey !== key) { rd.bnKey = key; rd.bnCols = paletteColors(P); }
    const cols = rd.bnCols, col = i => cols[i % cols.length], pulse = n ? Math.max(0, 1 - (t - sim.hits[n - 1].t) / 0.18) : 0;
    const fin = sim.fullT === null ? null : t - sim.fullT;
    const glow = g.createRadialGradient(CX, CY, RR * 0.2, CX, CY, RR * 1.5);
    glow.addColorStop(0, "rgba(0,0,0,0)"); glow.addColorStop(0.62, P.ringColor + "22"); glow.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    // every bounce shakes the picture a little, harder as the ball gets heavier
    if (pulse > 0 && fin === null) { const r = mulberry32(sim.frame * 31 + 7), k = pulse * (3 + 9 * sim.r / RR); g.translate((r() - 0.5) * k, (r() - 0.5) * k); }
    if (fin === null) {
      if (P.bnStrings) {   // one string per bounce, from where it hit the wall to the ball
        g.lineWidth = 2.5; g.lineCap = "round"; g.globalAlpha = 0.6;
        for (let i = Math.max(0, n - 240); i < n; i++) {
          const a = sim.hits[i].a; g.strokeStyle = col(i);
          g.beginPath(); g.moveTo(CX + Math.cos(a) * RR, CY + Math.sin(a) * RR); g.lineTo(sim.x, sim.y); g.stroke();
        }
        g.globalAlpha = 1;
      }
      // the ring: it flashes at every bounce
      g.strokeStyle = P.ringColor; g.shadowColor = P.ringColor; g.shadowBlur = 30 + pulse * 45; g.lineWidth = 10 + pulse * 8;
      g.beginPath(); g.arc(CX, CY, RR + 5 + g.lineWidth / 2, 0, TAU); g.stroke(); g.shadowBlur = 0;
      for (let i = Math.max(0, n - 240); i < n; i++) {   // a bright pin where each string is tied
        const a = sim.hits[i].a, k = Math.max(0, 1 - (t - sim.hits[i].t) / 0.35);
        g.fillStyle = col(i); g.beginPath(); g.arc(CX + Math.cos(a) * (RR + 5), CY + Math.sin(a) * (RR + 5), 6 + k * 12, 0, TAU); g.fill();
      }
      // sparks thrown back into the ring by the last bounces
      g.globalCompositeOperation = "lighter";
      for (let i = n - 1; i >= 0 && t - sim.hits[i].t < 0.5; i--) {
        const h = sim.hits[i], q = (t - h.t) / 0.5, r = mulberry32(i * 977 + 13), px = CX + Math.cos(h.a) * RR, py = CY + Math.sin(h.a) * RR;
        g.fillStyle = col(i); g.globalAlpha = 1 - q;
        for (let k = 0; k < 14; k++) {
          const a = h.a + Math.PI + (r() - 0.5) * 2.6, sp = 180 + r() * 620, d = sp * q * (1 - 0.45 * q) * 0.5;
          g.beginPath(); g.arc(px + Math.cos(a) * d, py + Math.sin(a) * d, (2 + r() * 5) * (1 - q), 0, TAU); g.fill();
        }
      }
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
      // a short tail behind the ball
      const tr = sim.trail, m = tr.length / 2;
      g.fillStyle = col(n);
      for (let i = 0; i < m - 1; i++) { g.globalAlpha = 0.03 + 0.14 * i / m; g.beginPath(); g.arc(tr[2 * i], tr[2 * i + 1], sim.r * (0.55 + 0.4 * i / m), 0, TAU); g.fill(); }
      g.globalAlpha = 1;
    }
    // the ball (at the end it fills the ring and beats)
    const c = col(fin === null ? n : Math.floor(t * 9)), br = fin === null ? sim.r * (1 + pulse * 0.05) : RR * (1 + 0.025 * Math.sin(fin * 22) * Math.max(0, 1 - fin));
    const grd = g.createRadialGradient(sim.x - br * 0.35, sim.y - br * 0.35, br * 0.05, sim.x, sim.y, br);
    grd.addColorStop(0, "#ffffff"); grd.addColorStop(0.25, c); grd.addColorStop(1, c);
    g.fillStyle = grd; g.shadowColor = c; g.shadowBlur = 24 + pulse * 30 + (fin !== null ? 60 : 0); g.beginPath(); g.arc(sim.x, sim.y, br, 0, TAU); g.fill(); g.shadowBlur = 0;
    g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,.85)"; g.stroke();
    if (fin !== null) {   // the ring bursts: a shock wave and its pieces fly away
      const q = Math.min(1, fin / 1.1), e = 1 - Math.pow(1 - q, 3);
      g.globalCompositeOperation = "lighter";
      g.strokeStyle = P.ringColor; g.globalAlpha = 1 - q; g.lineWidth = 26 * (1 - q) + 2; g.beginPath(); g.arc(CX, CY, RR + e * 760, 0, TAU); g.stroke();
      const r = mulberry32((P.seed >>> 0) * 131 + 5);
      for (let k = 0; k < 90; k++) {
        const a = r() * TAU, sp = 260 + r() * 1100, d = RR + sp * e * 0.9, sz = (5 + r() * 12) * (1 - q);
        g.fillStyle = col(k); g.beginPath(); g.arc(CX + Math.cos(a) * d, CY + Math.sin(a) * d, sz, 0, TAU); g.fill();
      }
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    }
    if (P.bnCount && n) {
      const fs = Math.max(26, Math.min(230, br * 0.95)) * (1 + pulse * 0.12);
      g.font = `900 ${fs}px "Montserrat", "Arial Black", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      g.lineWidth = Math.max(4, fs * 0.12); g.strokeStyle = "rgba(0,0,0,.55)"; g.lineJoin = "round";
      const ty = br < 30 ? sim.y - br - fs * 0.7 : sim.y + fs * 0.04;
      g.strokeText(n, sim.x, ty); g.fillStyle = "#fff"; g.fillText(n, sim.x, ty);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (fin !== null && fin < 0.3) { g.globalAlpha = 0.85 * (1 - fin / 0.3); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    paintTexts(g, P);
    if (rd === renderer && playing) live(sim);
  }

  /* ---- plugging it into the engine */
  const baseParams = getParams, baseMake = makeSim, baseMix = mixAudio, baseDraw = Renderer.prototype.draw;
  window.getParams = function () { const P = baseParams(); return on ? { ...P, ...values(), slBounce: true, layers: false, fusion: false, fn: false, br: false, duel: false } : P; };
  window.makeSim = function (P) { return P.slBounce ? new BounceSim(P) : baseMake(P); };
  window.mixAudio = function (sim, sr, pop) { return sim.isBounce ? mixBounce(sim, sr) : baseMix(sim, sr, pop); };
  Renderer.prototype.draw = function (sim) { return sim.isBounce ? drawBounce(this, sim) : baseDraw.call(this, sim); };

  window.SLBounce = {
    enable(v) { on = !!v; }, reset,
  };
})();
