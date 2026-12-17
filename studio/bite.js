// Theme "Bite Force" (2026-12-17): a simpler version of our most viral format (the Atelier's ultime.html).
// One after the other, animals bite a tower of real objects, each harder than the last (real bite forces, real breaking
// forces), and stop at the first one they can't break. The ultimate object waits at the top: someone breaks it, or nobody.
// Only the « tower » game of the Atelier, in its classic look: the person picks the animals, the length, the ending, the
// room; every « Shuffle » is a new video (new animals, objects, room).
// The engine itself (bite-engine.js, made by _outils/build_bite.py from ultime.html) is loaded only when the theme is
// chosen, then plugged into the studio's engine from the outside, like spiral.js: preview, sound and MP4 export.
(function () {
  "use strict";
  const ENGINE = "bite-engine.js?v=1b8a0d12";   // written by _outils/build_bite.py
  const FPS_ = 60, W_ = 1080, H_ = 1920, SR0 = 48000;
  const $ = id => document.getElementById(id);
  const KEY = "sl-bite";
  const DEF = { bfPack: "rand", bfLen: "long", bfEnd: "rand", bfHuman: true, bfSet: "rand", bfSide: "rand", bfVol: 1, bfBeat: false, bfMusVol: -9 };
  const PACK_NAMES = [["rand", "A different theme each time"], ["animals", "Every animal"], ["dogs", "Dogs"], ["cats", "Big cats"], ["dinos", "Dinosaurs and prehistoric beasts"],
    ["ocean", "Sharks and sea creatures"], ["bears", "Bears"], ["reptiles", "Reptiles"], ["primates", "Humans and apes"], ["legends", "Legends and monsters"], ["pets", "Pets"], ["safari", "Safari"]];
  const SET_NAMES = ["Workshop", "Black studio", "Lab", "Kitchen", "Ice floe", "Jungle", "Beach", "Space station", "Arena", "Backrooms", "Arcade", "Retro diner", "Gym", "Throne room", "Museum", "Garage"];
  // the Atelier's three formats: the length aimed at, how many animals, how many objects before the ultimate one
  const FORMATS = { short: { t: [30, 40], n: [6, 8], s: [4, 6] }, mid: { t: [45, 55], n: [8, 10], s: [6, 8] }, long: { t: [65, 80], n: [11, 14], s: [8, 10] } };

  /* ---- its settings: real inputs kept in the page, like spiral.js (the studio's panel borrows them) */
  const hold = $("slHold");
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  let on = false, core = null, loading = null, samplesP = null, music = null, musicName = "";
  const changed = id => { try { localStorage.setItem(KEY, JSON.stringify(values())); } catch {} if (on) onParamsChanged(id); };
  const mk = (id, type, extra) => { const e = document.createElement(type === "select" ? "select" : "input"); if (type !== "select") e.type = type; e.id = id; Object.assign(e, extra || {}); hold.append(e); return e; };
  for (const id of ["bfPack", "bfLen", "bfEnd", "bfSet", "bfSide"]) { const e = mk(id, "hidden"); e.value = saved[id] ?? DEF[id]; e.addEventListener("change", () => changed(id)); }
  for (const id of ["bfHuman", "bfBeat"]) { const e = mk(id, "checkbox"); e.checked = saved[id] ?? DEF[id]; e.addEventListener("change", () => changed(id)); }
  const range = (id, min, max, step, show) => {
    const e = mk(id, "range", { min, max, step }); e.value = saved[id] ?? DEF[id];
    const o = document.createElement("output"); o.id = "o_" + id; const sh = () => { o.textContent = show(+e.value); }; sh(); hold.append(o);
    e.addEventListener("input", sh); e.addEventListener("change", () => changed(id));
  };
  range("bfVol", 0, 1.5, 0.05, v => Math.round(v * 100) + " %");
  range("bfMusVol", -24, 0, 1, v => v + " dB");
  { const box = document.createElement("div"); box.id = "bfMusicBox"; box.className = "sl-music";
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "audio/*"; inp.id = "bfMusicFile";
    const name = document.createElement("span"); name.className = "sl-hint"; name.textContent = "No song: only the sound effects.";
    const clear = document.createElement("button"); clear.type = "button"; clear.className = "sl-btn"; clear.textContent = "Remove"; clear.hidden = true;
    inp.addEventListener("change", async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      name.textContent = "Reading " + f.name + "…";
      try {
        const ab = await f.arrayBuffer(), tmp = new OfflineAudioContext(1, 1, SR0), dec = await tmp.decodeAudioData(ab);
        const oc = new OfflineAudioContext(1, Math.ceil(dec.duration * SR0), SR0), s = oc.createBufferSource(); s.buffer = dec; s.connect(oc.destination); s.start();
        music = (await oc.startRendering()).getChannelData(0).slice(); musicName = f.name;
        name.textContent = f.name + " (" + Math.round(dec.duration) + " s): it plays under the bites, a little quieter at each bite."; clear.hidden = false; changed("bfMusic");
      } catch { name.textContent = "This file could not be read. Try an MP3, M4A or WAV."; }
      inp.value = "";
    });
    clear.addEventListener("click", () => { music = null; musicName = ""; name.textContent = "No song: only the sound effects."; clear.hidden = true; changed("bfMusic"); });
    box.append(inp, name, clear); hold.append(box); }
  function values() {
    const v = {}; for (const id of ["bfPack", "bfLen", "bfEnd", "bfSet", "bfSide"]) v[id] = $(id).value;
    for (const id of ["bfHuman", "bfBeat"]) v[id] = $(id).checked;
    v.bfVol = +$("bfVol").value; v.bfMusVol = +$("bfMusVol").value; v.bfMusic = musicName; return v;
  }
  function reset() {
    for (const id of ["bfPack", "bfLen", "bfEnd", "bfSet", "bfSide"]) $(id).value = DEF[id];
    for (const id of ["bfHuman", "bfBeat"]) $(id).checked = DEF[id];
    for (const id of ["bfVol", "bfMusVol"]) { $(id).value = DEF[id]; $(id).dispatchEvent(new Event("input")); }
    try { localStorage.setItem(KEY, JSON.stringify(values())); } catch {}
  }

  /* ---- the engine: loaded the first time the theme is chosen (the other themes never pay for it) */
  function load() {
    if (loading) return loading;
    const fonts = Promise.all(['26px "Archivo Black"', '46px "Archivo Black"'].map(f => document.fonts.load(f, "AZaz09!?"))).catch(() => {});
    const js = new Promise((ok, ko) => { const s = document.createElement("script"); s.src = ENGINE; s.onload = ok; s.onerror = ko; document.head.append(s); });
    loading = Promise.all([js, fonts]).then(() => {
      core = window.SLBiteCore;
      samplesP = core.loadSamples().then(() => { mixes.clear(); }, () => {});   // the real sound effects (2 MB): the synthesised ones until they are there
      if (on) onParamsChanged("seed");
    }, () => { loading = null; });
    return loading;
  }

  /* ---- one video = one plan, drawn from the seed and the settings (the same seed gives the same video) */
  const plans = new Map();
  function planOf(P) {
    const key = [P.seed, P.bfPack, P.bfLen, P.bfEnd, P.bfHuman, P.bfSet, P.bfSide].join("|");
    let pl = plans.get(key); if (pl) return pl;
    const seed = (P.seed >>> 0) % 99991 || 1, r = core.rng(seed * 977 + 11), F = FORMATS[P.bfLen] || FORMATS.long, pick = ([a, b]) => a + Math.floor(r() * (b - a + 1));
    const target = pick(F.t), n = pick(F.n), steps = pick(F.s);
    const packs = ["animals", ...Object.keys(core.PACKS)], roster = P.bfPack === "rand" ? packs[Math.floor(r() * packs.length)] : P.bfPack;
    pl = core.buildPlan(seed, n, steps, target, P.bfEnd || "rand", "tower", roster, P.bfHuman !== false);
    pl.mirror = P.bfSide === "right" ? true : P.bfSide === "left" ? false : r() < 0.5;
    pl.style = "classic"; pl.layout = "classic";
    const si = Math.floor(r() * core.THEMES.length); pl.themeI = P.bfSet === "rand" || P.bfSet === "" ? si : Math.min(core.THEMES.length - 1, +P.bfSet || 0);
    pl.key = key;
    if (plans.size > 6) plans.delete(plans.keys().next().value);
    plans.set(key, pl); return pl;
  }

  /* ---- the simulation the studio's engine plays: it steps the Atelier's own simulation, one picture at a time */
  class BiteSim {
    constructor(P) {
      this.P = P; this.isBite = true;
      // fields the engine reads on any simulation
      this.pops = []; this.impacts = []; this.elims = []; this.impactsV = []; this.elimsV = []; this.events = [];
      this.explodeT = null; this.explodeVT = null; this.capT = null; this.cnt = null; this.winner = null; this.firstPop = null;
      this.t = 0; this.vt = 0; this.frame = 0; this.done = false;
      if (!core) { this.pending = true; this.endT = 60; load(); return; }   // the engine is on its way: a dark picture meanwhile
      this.plan = planOf(P); this.inner = new core.Sim(this.plan); this.endT = core.endR(this.plan);
    }
    count() { return this.inner ? this.inner.ei : 0; }
    lastPopT() { return -9; }
    timeScale() { return 1; }
    step() {
      this.frame++;
      if (this.pending) { this.t = this.vt = this.frame / FPS_; return; }
      this.inner.step(); this.t = this.vt = this.inner.rt;
      if (this.inner.rt >= this.endT - 1e-6) this.done = true;
    }
  }

  /* ---- sound: the Atelier's own mix (real sound effects, the person's song under them), the same in preview and export */
  const mixes = new Map();
  function mixKey(sim) { return [sim.plan.key, sim.P.bfVol, sim.P.bfBeat, sim.P.bfMusVol, sim.P.bfMusic, core.samplesReady()].join("|"); }
  function mixFor(sim, dur) {
    core.setMusic(music && sim.P.bfMusic ? music : null);
    core.UI.musicVol.value = sim.P.bfMusVol ?? -9;
    const out = core.mixAudio(sim.plan, dur, !!sim.P.bfBeat), n = Math.min(out.length, Math.ceil(dur * SR0)), k = +sim.P.bfVol;
    const o = out.subarray(0, n); if (k !== 1) for (let i = 0; i < n; i++) o[i] *= k;
    return o;
  }
  function mixBite(sim, sr) {
    const n = Math.ceil(sim.endT * sr);
    if (sim.pending || !core) return new Float32Array(n);
    const m = mixFor(sim, sim.endT); if (sr === SR0) return m;
    const o = new Float32Array(n), q = SR0 / sr; for (let i = 0; i < n; i++) { const x = i * q, j = Math.floor(x), f = x - j; o[i] = (m[j] || 0) * (1 - f) + (m[j + 1] || 0) * f; }
    return o;
  }
  // the preview plays the same mix: worked out once per video, just after the picture (the tap answers first)
  let live = null, waiting = null;
  function stopLive() { if (!live) return; try { live.src.stop(); } catch {} live = null; }
  function liveAudio(sim) {
    if (!(playing && on && !muted && typeof audioCtx !== "undefined" && audioCtx && !sim.done && !sim.pending && core)) { stopLive(); return; }
    const key = mixKey(sim), m = mixes.get(key);
    if (!m) {
      stopLive();
      if (waiting !== key) { waiting = key; setTimeout(() => { if (waiting !== key) return; const a = performance.now(); mixes.set(key, mixFor(sim, sim.endT)); waiting = null; if (mixes.size > 3) mixes.delete(mixes.keys().next().value); window.slBiteMixMs = performance.now() - a; }, 0); }
      return;
    }
    if (!m.buf || m.buf.ctx !== audioCtx) { const b = audioCtx.createBuffer(1, m.length, SR0); b.copyToChannel(m, 0); m.buf = b; b.ctx = audioCtx; }
    const now = audioCtx.currentTime;
    if (live && live.sim === sim && live.key === key && Math.abs(live.from + (now - live.at) - sim.vt) < 0.25) return;
    stopLive();
    const src = audioCtx.createBufferSource(); src.buffer = m.buf; src.connect(audioCtx.destination); src.start(0, Math.max(0, sim.vt));
    live = { sim, key, src, at: now, from: sim.vt };
  }

  /* ---- drawing: the Atelier's picture, then the studio's texts */
  function drawBite(rd, sim) {
    const g = rd.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.shadowBlur = 0; g.filter = "none";
    if (sim.pending) {
      g.fillStyle = "#0b0a12"; g.fillRect(0, 0, W_, H_);
      g.fillStyle = "rgba(255,255,255,.7)"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = '800 54px "Montserrat", "Arial Black", sans-serif'; g.fillText("Getting the jaws ready…", W_ / 2, H_ / 2);
      return;
    }
    core.setTheme(sim.plan.themeI); core.setStyle("classic");
    g.save(); core.render(g, sim.plan, sim.inner, sim.inner.t); g.restore();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.shadowBlur = 0; g.filter = "none";
    // the studio's texts: the hook above the banner, the call to comment under the force meter
    const P = sim.P; paintTexts(g, { ...P, textPosTop: Math.min(P.textPosTop ?? 17.75, 10), textPosBot: Math.max(P.textPosBot ?? 77.75, 84) });
    if (rd === renderer) liveAudio(sim);
  }

  /* ---- plugging it into the engine */
  const baseParams = getParams, baseMake = makeSim, baseMix = mixAudio, baseDraw = Renderer.prototype.draw, baseEnsure = window.ensureAudio;
  window.getParams = function () { const P = baseParams(); return on ? { ...P, ...values(), slBite: true, slSpiral: false, slBounce: false, layers: false, fusion: false, fn: false, br: false, duel: false } : P; };
  window.makeSim = function (P) { return P.slBite ? new BiteSim(P) : baseMake(P); };
  window.mixAudio = function (sim, sr, pop) { return sim.isBite ? mixBite(sim, sr) : baseMix(sim, sr, pop); };
  Renderer.prototype.draw = function (sim) { return sim.isBite ? drawBite(this, sim) : baseDraw.call(this, sim); };
  // before an export, the engine and its real sound effects must be there (the mix is made right after the pictures)
  if (typeof baseEnsure === "function") window.ensureAudio = async function () { const r = await baseEnsure.apply(this, arguments); if (on) { await load(); if (samplesP) await samplesP; } return r; };
  // the sound must never play on: paused, over, another video or another theme
  setInterval(() => { if (live && (!playing || !on || muted || live.sim.done || (typeof sim !== "undefined" && sim !== live.sim))) stopLive(); }, 200);
  window.SLBite = { enable(v) { on = !!v; if (on) load(); else stopLive(); }, reset, captionTag: P => { const pl = core && P && P.slBite ? planOf(P) : null; return pl && core.PACKS[pl.roster] ? core.PACKS[pl.roster].tag : "#animals"; } };
  window.SLBite.PACK_NAMES = PACK_NAMES; window.SLBite.SET_NAMES = SET_NAMES;
})();
