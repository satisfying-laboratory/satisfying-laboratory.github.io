// Keeps the studio quick to answer a click or a tap, on slow computers and phones too. Loaded after the Atelier engine and
// plugged into it from the outside: the engine's own code is not changed.
//
// Three things used to keep the page busy, and a click had to wait for them:
//   0. For every new set of settings, the engine looks for the way to make the first ball pop at the chosen moment: it
//      replays the start of the video up to 800 times. That froze the page for half a second on a fast computer, and
//      up to 4 seconds on a slow one, right when a button was pressed.
//      Here: the worker (see 1) does that search. The click is answered at once, the preview waits at its first
//      picture with a small "preparing" sign (SLSmooth.onBusy, drawn by studio.js), and starts when the plan is there.
//      The export, the measure and the tests never use a video without its plan.
//   1. After every change of a setting, the engine plays the whole video in fast-forward, unseen, to know how long it is.
//      With thousands of balls that is several seconds of work, done on the page itself.
//      Here: a light video (Music, Bounce) is still measured on the page, a few thousandths of a second at a time. A heavy
//      one (the crushers) is measured by a "worker": a second copy of the engine that the browser runs beside the page,
//      so the page stays free. If the worker cannot be used, the measure waits for quiet moments instead.
//   2. When the preview cannot keep up (the crowded end of a video), the engine computed up to 8 pictures of the
//      simulation before showing one, to catch up: the page froze for that long, then fell behind again.
//      Here: once the time for one picture is spent, no more catching up. The preview slows down instead of freezing.
// Neither changes the video itself: the export computes every picture, as before.
//   3. A device can still be too slow for a video with thousands of balls. That is noticed here, in two ways: the
//      measure of the video counts the pictures that took too long to compute, and so does the preview while it plays.
//      The studio is then told (SLSmooth.onSlow), and shows a warning with a tip (studio.js).
//
// This same file is also the worker (the part at the top, run when there is no page around it).
(function () {
  "use strict";

  /* ------------------------------------------------------------ the worker: the engine, with a pretend page around it */
  if (typeof document === "undefined") {
    const later = self.setTimeout.bind(self);
    let latest = 0, latestPlan = 0;
    function boot(m) {
      // the engine talks to its page all the time (its controls, its canvas). Here there is no page: everything it asks
      // for is a stand-in that accepts anything. Its controls keep the values they had on the real page.
      const NULLS = new Set(["firstChild", "lastChild", "parentNode", "parentElement", "nextSibling", "previousSibling", "firstElementChild", "lastElementChild", "nextElementSibling", "previousElementSibling", "onload", "onerror", "onclick"]);
      const TEXTS = new Set(["value", "textContent", "innerHTML", "innerText", "id", "className", "type", "src", "href", "name", "tagName", "title", "placeholder", "cssText", "font", "fillStyle", "strokeStyle"]);
      const LISTS = new Set(["children", "childNodes", "options", "files", "selectedOptions", "elements", "items"]);
      const FINDERS = new Set(["querySelectorAll", "getElementsByTagName", "getElementsByClassName", "getElementsByName"]);
      const els = new Map();
      const make = seed => {
        const own = new Map(Object.entries(seed || {}));
        const p = new Proxy(function () {}, {
          get(t, k) {
            if (own.has(k)) return own.get(k);
            if (k === Symbol.toPrimitive) return hint => (hint === "number" ? 0 : "");
            if (k === Symbol.iterator) return function* () {};
            if (typeof k === "symbol" || k === "then" || k === "toJSON") return undefined;
            if (NULLS.has(k)) return null;
            if (TEXTS.has(k)) return "";
            if (k === "checked" || k === "disabled" || k === "hidden" || k === "open") return false;
            if (k === "length") return 0;
            if (LISTS.has(k)) return [];
            if (FINDERS.has(k)) return () => [];
            const v = make(); own.set(k, v); return v;
          },
          set(t, k, v) { own.set(k, v); if (k === "id" && typeof v === "string") els.set(v, p); return true; },
          has() { return true; },
          deleteProperty(t, k) { own.delete(k); return true; },
          apply() { return make(); },
          construct() { return make(); },
        });
        return p;
      };
      for (const [id, seed] of Object.entries(m.page)) els.set(id, make({ id, ...seed }));
      // an id the page did not have: a stand-in as well (the engine sometimes builds an id from another control's data)
      const byId = id => { id = String(id); let e = els.get(id); if (!e) els.set(id, e = make()); return e; };
      const doc = make({ getElementById: byId, readyState: "complete", visibilityState: "hidden", hidden: true });
      const store = { getItem: () => null, setItem() {}, removeItem() {}, clear() {}, key: () => null, length: 0 };
      const nothing = () => 0, Stand = function () { return make(); };
      Object.assign(self, { window: self, document: doc, localStorage: store, sessionStorage: store, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
        requestAnimationFrame: nothing, cancelAnimationFrame: nothing, setInterval: nothing, setTimeout: nothing, requestIdleCallback: nothing,
        alert: nothing, confirm: () => false, prompt: () => null, scrollTo: nothing, open: nothing, getComputedStyle: () => make(), matchMedia: () => make(),
        fetch: () => new Promise(() => {}), history: make(), screen: make(), speechSynthesis: make(), visualViewport: make() });
      for (const n of ["Image", "Audio", "AudioContext", "webkitAudioContext", "OfflineAudioContext", "FontFace", "ResizeObserver", "IntersectionObserver", "MutationObserver", "FileReader", "Path2D", "DOMParser",
        "HTMLElement", "HTMLCanvasElement", "HTMLInputElement", "HTMLSelectElement", "HTMLImageElement", "Element", "Node", "VideoEncoder", "AudioEncoder", "VideoFrame"]) if (!(n in self) || n === "VideoEncoder" || n === "AudioEncoder") try { self[n] = Stand; } catch {}
      for (const url of m.scripts) importScripts(url);
      if (typeof makeSim !== "function") throw new Error("no makeSim");
    }
    self.onmessage = async e => {
      const m = e.data;
      if (m.scripts) {
        try { boot(m); self.postMessage({ ready: true }); } catch (err) { self.postMessage({ ready: false, error: String(err && err.stack || err).slice(0, 400) }); }
        return;
      }
      if (m.plan) {   // the plan for the first pop of a video (only the newest question counts: a slider being dragged asks many; « keep »: the Timing step's, never dropped)
        if (!m.keep) {
          latestPlan = m.id; await new Promise(r => later(r, 4));
          if (latestPlan !== m.id) { self.postMessage({ id: m.id, dropped: true }); return; }
        }
        try { self.postMessage({ id: m.id, res: firstPopPlan(m.plan) }); } catch (err) { self.postMessage({ id: m.id, error: String(err && err.stack || err).slice(0, 400) }); }
        return;
      }
      if (!m.keep) latest = m.id;
      try {
        const s = makeSim(m.P); let last = performance.now(), slow = 0, popVT = null;
        while (!s.done) {
          const a = performance.now(); s.step(); if (performance.now() - a > m.slowMs) slow++;
          if (popVT === null && s.firstPop !== null) popVT = s.vt;
          if (performance.now() - last > 40) {   // a newer question may have arrived: this one is then dropped (not the Timing step's)
            await new Promise(r => later(r, 0)); last = performance.now();
            if (!m.keep && latest !== m.id) { self.postMessage({ id: m.id, dropped: true }); return; }
          }
        }
        self.postMessage({ id: m.id, end: s.endT, first: s.firstPop ?? null, popVT, capVT: s.capT ?? null, slow });
      } catch (err) { self.postMessage({ id: m.id, error: String(err && err.stack || err).slice(0, 400) }); }
    };
    return;
  }

  /* ------------------------------------------------------------ the page */
  const ME = document.currentScript.src;
  const WAIT = 250;      // ms without a change before measuring (a slider being dragged changes many times a second)
  const PLAN_WAIT = 50;  // ms without a change before asking for the plan of the first pop
  const SLICE = 4;       // ms of measuring in one go, on the page
  const HEAVY = 2;       // ms: one picture of the simulation costing more than this is too much for the page
  const QUIET = 1000;    // ms without a click, a key or a touch before the page dares a heavy picture (no worker only)
  const BUDGET = 8;      // ms: the preview stops catching up once it has spent this on one screen refresh
  const SLOW = 40;       // ms: a screen refresh of the preview that takes longer than this is a slow one (under 25 a second)
  const SLOW_STEP = 33;  // ms: the same, for one picture of the simulation alone (drawing it comes on top)
  const NEED = 20;       // this many slow ones in one video: the device is too slow for these settings
  const now = () => performance.now();
  const api = window.SLSmooth = { worker: "not started", error: null, where: null, off: false, slow: false, onSlow: null, busy: false, onBusy: null };
  let liveSlow = 0;   // slow screen refreshes of the preview since the last restart
  const verdict = slow => { api.slow = slow; if (api.onSlow) try { api.onSlow(slow); } catch {} };

  /* 1. how long the video is */
  let lastInput = 0;
  for (const ev of ["pointerdown", "pointerup", "keydown", "input", "wheel", "touchstart"]) addEventListener(ev, () => { lastInput = now(); }, { capture: true, passive: true });

  let worker = null, ready = null, asked = 0;
  const waiting = new Map();
  function giveUp(why) { api.worker = "unavailable"; api.error = why || null; try { console.warn("Studio: no worker, the page does the heavy work itself.", why || ""); } catch {} if (worker) { try { worker.terminate(); } catch {} worker = null; } for (const f of waiting.values()) f(null); waiting.clear(); }
  function startWorker() {
    if (ready) return ready;
    return (ready = new Promise(done => {
      if (!window.Worker || !window.Blob || !window.URL) { giveUp("no worker in this browser"); done(false); return; }
      try {
        const scripts = [], here = location.origin;
        for (const s of document.scripts) {   // the same scripts as the page, in the same order: the engine and what is plugged into it
          if (!s.src) { if (/\bfunction makeSim\b/.test(s.textContent)) scripts.push(URL.createObjectURL(new Blob([s.textContent], { type: "text/javascript" }))); }
          else if (s.src.startsWith(here) && !/\/(studio|smooth)\.js(\?|$)|\/(vendor|_outils)\//.test(s.src)) scripts.push(s.src);   // not the account service nor the MP4 module: the worker only measures
        }
        const page = {};   // the engine's controls, with their values
        for (const el of document.querySelectorAll("[id]")) page[el.id] = "value" in el ? { value: String(el.value), checked: !!el.checked, type: el.type || "", dataset: { ...el.dataset } } : { dataset: { ...el.dataset } };
        worker = new Worker(ME);
        const timer = setTimeout(() => { giveUp("the worker did not start"); done(false); }, 15000);
        worker.onerror = e => { clearTimeout(timer); giveUp("worker: " + (e && e.message)); done(false); };
        worker.onmessage = e => {
          const m = e.data;
          if ("ready" in m) { clearTimeout(timer); if (m.ready) { api.worker = "ready"; done(true); } else { giveUp(m.error); done(false); } return; }
          const f = waiting.get(m.id); waiting.delete(m.id);
          if (m.error) giveUp(m.error);
          if (f) f(m.error || m.dropped ? null : m);
        };
        worker.postMessage({ scripts, page });
      } catch (err) { giveUp(String(err)); done(false); }
    }));
  }
  async function askWorker(P, plan, keep) {   // plan: only the plan for the first pop, not the whole video; keep: never dropped for a newer question
    if (!(await startWorker()) || !worker) return null;
    return new Promise(done => {
      const id = ++asked; waiting.set(id, done);
      try { worker.postMessage(plan ? { id, plan: P, keep: !!keep } : { id, P, slowMs: SLOW_STEP, keep: !!keep }); } catch (err) { waiting.delete(id); done(null); }   // settings that cannot be sent
    });
  }
  const pause = () => new Promise(r => setTimeout(r, 0));
  const idle = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 400 }) : setTimeout(r, 60)));

  /* 0. the plan for the first pop: found by the worker, while the preview waits */
  const basePlan = window.firstPopPlan, baseRestart = window.restart, baseSeek = window.seek, plans = new Map();
  let inRestart = false, wanted = null, planTok = 0, holding = false;
  const keyOf = P => { const k = { ...P, maxDur: 0, fMaxDur: 0 }; try { for (const v of VISUAL_ONLY) delete k[v]; } catch {} return JSON.stringify(k); };   // as the engine names its plans
  const hold = on => { if (holding === on) return; holding = api.busy = on; if (api.onBusy) try { api.onBusy(on); } catch {} };
  window.firstPopPlan = function (P) {
    if (api.off) return basePlan(P);
    const key = keyOf(P);
    if (plans.has(key)) return plans.get(key);
    let known = false; try { known = planCache.has(key); } catch {}
    if (known || !inRestart || api.worker === "unavailable") return basePlan(P);   // already found, or not the preview: the real thing, now
    wanted = { key, P }; return null;   // the preview: shown at once, its plan is on its way
  };
  window.restart = function () {
    wanted = null; inRestart = true;
    try { baseRestart(); } finally { inRestart = false; }
    const w = wanted, tok = ++planTok;
    if (!w) { hold(false); return; }
    hold(true);
    new Promise(r => setTimeout(r, PLAN_WAIT)).then(() => tok === planTok ? askWorker(w.P, true) : null).then(async m => {
      if (tok !== planTok) return;   // the settings changed again meanwhile
      if (plans.size > 300) plans.clear();
      if (m && m.res) plans.set(w.key, m.res);
      else {   // no worker: found here, once the "preparing" sign is on screen
        await new Promise(r => setTimeout(r, 60)); if (tok !== planTok) return;
        plans.set(w.key, basePlan(w.P));
      }
      window.restart();   // the same video, this time with its plan
    });
  };
  window.seek = async function (target) { while (holding) await new Promise(r => setTimeout(r, 30)); return baseSeek(target); };
  setTimeout(startWorker, 300);   // ready before the first change of a setting

  // what the engine's own measure also keeps up to date, in the versions of the engine that have them
  const setFirst = v => { try { knownFirst = v; } catch {} }, guide = () => { try { crSync(); } catch {} };
  let timer = 0;
  async function measure(tok) {
    if (holding) return;   // the preview has no plan yet: it restarts, and asks for the measure again, when it has
    const P = getParams(), done = fulls.get(keyOf(P));
    if (done) { knownEnd = done.end; setFirst(done.first ?? null); updateScrub(); guide(); verdict(done.slow >= NEED || liveSlow >= NEED); return; }   // the Timing step has just played this very video
    const s = makeSim(P);
    let heavy = false, slow = 0;
    while (!s.done && !heavy) {   // light pictures: here, a few ms at a time
      const a = now();
      while (!s.done) { const b = now(); s.step(); const c = now(); if (c - b > HEAVY) { heavy = true; break; } if (c - a > SLICE) break; }
      if (s.done || heavy) break;
      await pause(); if (tok !== durToken) return;
    }
    if (heavy && !P.fn && !api.off) {   // heavy pictures: the worker does the whole video again, beside the page
      const m = await askWorker(P);
      if (tok !== durToken) return;
      if (m) { api.where = "worker"; knownEnd = m.end; setFirst(m.first ?? null); updateScrub(); guide(); verdict(m.slow >= NEED || liveSlow >= NEED); return; }
    }
    while (!s.done) {   // no worker: a heavy picture at a time, only when nobody is using the page
      await idle(); if (tok !== durToken) return;
      if (knownEnd !== null) return;   // the preview reached the end first: the engine wrote the length itself
      if (playing || now() - lastInput < QUIET) continue;
      const a = now(); let b = a; do { s.step(); const c = now(); if (c - b > SLOW_STEP) slow++; b = c; } while (!s.done && b - a < SLICE);
    }
    api.where = "page"; knownEnd = s.endT; setFirst(s.firstPop ?? null); updateScrub(); fnInfoUpdate(s); guide(); verdict(slow >= NEED || liveSlow >= NEED);
  }
  window.measureDuration = function () {
    const tok = ++durToken; knownEnd = null; setFirst(null); updateScrub(); guide(); liveSlow = 0;
    clearTimeout(timer); timer = setTimeout(() => { if (tok === durToken) measure(tok); }, WAIT);
  };
  measureDuration();   // replaces the measure the engine started while loading

  /* 4. for the Timing step of the studio (studio.js): the plan of the first pop, and the whole video played unseen, for
     settings that are not (yet) those of the page. Both by the worker when there is one, and never dropped for a newer
     question. A video played here is remembered, so that the measure above does not play it again once it is chosen. */
  const fulls = new Map();
  api.plan = async function (P) {
    const key = keyOf(P);
    if (plans.has(key)) return plans.get(key);
    const m = api.off ? null : await askWorker(P, true, true);
    let res = m && m.res;
    if (!res) { await new Promise(r => setTimeout(r, 30)); res = basePlan(P); }   // no worker: here, at once
    if (plans.size > 300) plans.clear();
    plans.set(key, res); return res;
  };
  api.full = async function (P) {   // { end, popVT, capVT, first, slow } (video seconds, except first: simulation seconds)
    const key = keyOf(P);
    if (fulls.has(key)) return fulls.get(key);
    let r = api.off ? null : await askWorker(P, false, true);
    if (r) r = { end: r.end, popVT: r.popVT, capVT: r.capVT, first: r.first, slow: r.slow };
    else {   // no worker: here, a few ms at a time
      const s = makeSim(P); let popVT = null, slow = 0, a = now();
      while (!s.done) {
        const b = now(); s.step(); if (now() - b > SLOW_STEP) slow++;
        if (popVT === null && s.firstPop !== null) popVT = s.vt;
        if (now() - a > SLICE * 3) { await pause(); a = now(); }
      }
      r = { end: s.endT, popVT, capVT: s.capT ?? null, first: s.firstPop ?? null, slow };
    }
    if (fulls.size > 60) fulls.clear();
    fulls.set(key, r); return r;
  };

  /* 2. the preview never spends more than BUDGET ms catching up */
  const baseLoop = window.loop;
  window.loop = function (ts) {
    if (api.off) return baseLoop(ts);
    if (holding) { lastTs = ts; requestAnimationFrame(loop); return; }   // waiting for the plan of the first pop
    const s = sim, real = s.step, mine = Object.prototype.hasOwnProperty.call(s, "step"), t0 = now();
    let n = 0;
    s.step = function () { if (n++ && now() - t0 > BUDGET) return; return real.call(this); };
    try { return baseLoop(ts); } finally {
      if (mine) s.step = real; else delete s.step;
      if (now() - t0 > SLOW && ++liveSlow === NEED) verdict(true);
    }
  };
})();
