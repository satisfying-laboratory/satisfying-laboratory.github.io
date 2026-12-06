// The Music theme of the studio, made to look and move like its reference video. Loaded after the Atelier engine and
// plugged into it from the outside: the engine's own code is not changed.
//
// Reference (since 2026-12-04): TikTok @mindconnect21 video 7709432068890987798 (58 s, 1080 x 1920, 60 fps, 7.5 million
// views), measured frame by frame on 2026-12-04 (scripts in the scratchpad of that session; the numbers are kept here):
//   - a small dark disc, centre (536, 902): 58 px above the middle of the picture, radius ~232, with a glowing white
//     edge and white dust that twinkles inside it; the counter in the middle, big, white, solid: 2000 at the start
//   - rings all around it to the corners, thin and light: 6.5 px apart at the disc, ~18 px at 740 px (a tunnel seen
//     from the front), the line about half of the spacing. Colours along the stack: teal #79eff3, ice #d2ecf4, lavender
//     #b5acf0, one round every ~60 rings, the bands drifting slowly; background #070a1a. Turning slowly (12 degrees a
//     second here): faster, the far rings drift apart and the wedge spreads into a wide dark patch
//   - one opening of ~40 degrees per ring, the openings lined up into one dark wedge with ragged (staircase) edges that
//     turns slowly round
//   - a small glowing ball with a short comet tail, its colour changing (yellow, green, pink, cyan)
//   - what makes it work: the ball is trapped in the disc (it bounces, the counter stands still, the music is quiet:
//     about a third of its volume, not muffled) or it escapes (it sits in the opening at the edge of the disc while the
//     rings flow in and break, ~65 a second, and the music plays loud). Measured: trapped 0-5.5 s, escapes of 0.5 to 5 s
//     (6-10, 14-18.5, 22.5-24.5, 26.5-27, 30.5-35.5, 39-40.5, 43.5-44 s), trapped 2 to 4 s between them; the last
//     escape (47.5-50.5 s) speeds up to the end and breaks every layer left
//   - at 0: the rings and the disc fade, and a round audio visualiser of the song (bars all round, teal at the top and
//     bottom, lavender on the sides, a white wavy circle inside) plays the music loud for ~6 s, then fades out
//   - no text on the picture, no shake, no zoom
//   - nothing is steered: the ball bounces like a real ball and escapes when it happens to reach the opening (see runOne)
// Here too the ball finds the escapes by itself (a first version planned them: it could be seen heading for the exit),
// and the music gets loud because it escapes. With a song, the part of the song is picked so that the last escape (the
// one that ends on 0) falls on its strongest drop.
(function () {
  "use strict";

  /* ------------------------------------------------------------ the drops of a song: where it gets loud all of a sudden */
  // mono: the samples, sr: samples a second. Returns [{ t, s }]: the time (s) of each drop and how strong it is, sorted by time.
  function findDrops(mono, sr) {
    const hop = Math.max(1, Math.round(sr * 0.05)), n = Math.floor(mono.length / hop);   // 20 values a second
    if (n < 200) return [];
    // three curves: the loudness, the bass (under ~150 Hz) and the highs (over ~2.5 kHz). Today's songs are mastered
    // so loud that the loudness alone hardly moves: a drop is mostly the bass and the highs coming in.
    const lp = fc => { const w = TAU_ * fc / sr, al = Math.sin(w) / 1.4142, c = Math.cos(w), a0 = 1 + al;
      return { b0: (1 - c) / 2 / a0, b1: (1 - c) / a0, b2: (1 - c) / 2 / a0, a1: -2 * c / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 }; };
    const run = (f, x) => { const y = f.b0 * x + f.b1 * f.x1 + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2; f.x2 = f.x1; f.x1 = x; f.y2 = f.y1; f.y1 = y; return y; };
    const L1 = lp(150), L2 = lp(2500), E = new Float32Array(n), B = new Float32Array(n), Hh = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let se = 0, sb = 0, sh = 0; const a = i * hop;
      for (let k = 0; k < hop; k++) { const v = mono[a + k], lo = run(L1, v), hi = v - run(L2, v); se += v * v; sb += lo * lo; sh += hi * hi; }
      E[i] = 10 * Math.log10(1e-9 + se / hop); B[i] = 10 * Math.log10(1e-9 + sb / hop); Hh[i] = 10 * Math.log10(1e-9 + sh / hop);
    }
    const smooth = x => { const o = new Float32Array(n), w = 4; for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = i - w; k <= i + w; k++) if (k >= 0 && k < n) { s += x[k]; c++; } o[i] = s / c; } return o; };
    let top = -1e9; for (let i = 0; i < n; i++) top = Math.max(top, E[i]);
    const on = i => E[i] > top - 30;   // the silences at the start and the end do not count in the averages
    const zs = x => { let m = 0, c = 0; for (let i = 0; i < n; i++) if (on(i)) { m += x[i]; c++; } m /= c || 1; let s = 0; for (let i = 0; i < n; i++) if (on(i)) s += (x[i] - m) ** 2; s = Math.sqrt(s / (c || 1)) || 1; return x.map(v => (v - m) / s); };
    const zE = zs(smooth(E)), zB = zs(smooth(B)), zH = zs(smooth(Hh)), f = new Float32Array(n);
    for (let i = 0; i < n; i++) f[i] = (zE[i] + zB[i] + 0.6 * zH[i]) / 2.6;
    const pre = new Float64Array(n + 1); for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + f[i];
    const avg = (a, b) => { a = Math.max(0, a); b = Math.min(n, b); return b > a ? (pre[b] - pre[a]) / (b - a) : 0; };
    // a drop: the next 3 s much stronger than the 3 s before, and strong in themselves
    const score = new Float32Array(n);
    for (let i = 60; i < n - 60; i++) { const after = avg(i, i + 60); score[i] = 1.6 * (after - avg(i - 60, i)) + 0.3 * after; }
    const out = [];
    for (let i = 60; i < n - 60; i++) {
      if (score[i] < 0.3) continue;
      let best = true; for (let k = i - 100; k <= i + 100 && best; k++) if (k !== i && k >= 0 && k < n && score[k] > score[i]) best = false;   // the best within 5 s
      if (!best) continue;
      let j = i, jump = -1e9;   // the drop itself: the biggest jump of the bass and the loudness within 0.6 s
      for (let k = Math.max(1, i - 12); k <= Math.min(n - 1, i + 12); k++) { const d = (B[k] - B[k - 1]) + (E[k] - E[k - 1]); if (d > jump) { jump = d; j = k; } }
      out.push({ t: j * hop / sr, s: score[i] });
    }
    return out.sort((a, b) => a.t - b.t);
  }
  const TAU_ = Math.PI * 2;
  if (typeof window === "undefined") { if (typeof module !== "undefined") module.exports = { findDrops }; return; }
  if (typeof LayerScriptSim === "undefined") return;

  /* ------------------------------------------------------------ the measured values */
  const STRONG = 0.8;       // a drop: at least this score (findDrops)
  const OY = -58;           // the disc sits 58 px above the middle of the picture
  const COLOUR_ROUND = 60, COLOUR_DRIFT = 5;   // rings for one round of the three colours; rings a second the bands drift
  const BALL_COLS = ["#ffe45c", "#7dff8a", "#ff6ad5", "#6ff0ff", "#ffffff"];   // the ball changes colour at every bounce
  const OUT = 3;            // during an escape the ball sits OUT x its radius beyond the edge of the disc
  // the values that have no control in the engine: always these in the studio
  const FIXED = { lyScript: true, lyLines: false, lyTunnel: false, lyLayout: "round", lyVaried: false, lyCrescendo: false, lySpin: 0, lyCurve: 0,
    lyR0f: 0.5, lyRampT: 0.4, lyDmin: 0.25, lyDust: false, lyAutoCount: false, lyRing: false, lyZoom: 0, lyOpenN: 1, lySmallEvery: 0, lySmallMax: 0.3,
    lyMuffle: 16000, lyTextEnd: false, lyDrops: "" };   // lyMuffle so high that the quiet music is only quieter, as in the reference
  // the starting values of the studio's Music (studio.js applies them; they all have a control)
  const DEFAULTS = { lyArena: 232, lyBall: 10, lySpeed: 700, lySpace: 6.5, lyPersp: true, lyThick: 0.42, lyThickVar: 0, lyBoldEvery: 0, lyRainbow: false,
    lyGap: 45, lyRot: -12, lyRotSame: true, lyBlockMin: 10, lyBlockMax: 30, lyJitter: 1.5, lyWave: 0, lyRate: 100, lyTail: 1, lyChorusDur: 3, lyEndText: "ESCAPED!",   // lyTail: 1 s of ending after the last escape (text and exit; from 2.5 s, the visualiser after)
   
    lyDropDur: 3, lyTarget: 45, lyVol: 1, lyLowVol: 0.35,
    lyColA: "#79eff3", lyColB: "#d2ecf4", lyColC: "#a98cf0", lyBg: "#070a1a" };
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ------------------------------------------------------------ the ball goes its own way; the rings meet it
     How the reference makes the ball escape at set times with no odd bounce: the ball is never steered. It goes straight
     at a steady speed and bounces off the wall like a real ball (same angle out as in, give or take 4 degrees). It is
     the rings that are placed for it: each ring turns at its own steady speed, and where its opening is at a given
     moment is chosen so that the opening is exactly where the ball touches it when it should go through.
       - trapped: every touch of the wall is on solid ring. When an escape is due, the first touch of the wall from 0.25 s
         before its time on is the way out, as long as a turning speed can be found for that ring whose opening
         was never where the ball touched it before and is there now; if none fits, the next touch (a bounce later)
       - escaping: the ball sits just beyond the edge of the disc while the rings flow in; each ring it reaches has its
         opening where the ball is at that moment, until the escape has lasted its time: the next ring is solid there and
         the ball bounces back in off it. That ring is the one it is trapped in next.
       - the last escape breaks every ring left, faster and faster (from 0.3 to 3 times the mean pace).
     The ball touches the wall every 0.3 to 0.5 s: an escape starts at its time or up to one bounce later. Several runs
     of the ball (seeds) are tried and the one closest to the times is kept. It is all worked out once, here, from the
     settings and the times: the page and the worker that measures the videos (smooth.js) get the same. */
  const runs = new Map();
  const runKey = (P, sched) => [P.seed, P.lyArena, P.lyBall, P.lySpeed, P.lyGap, P.lyRot, P.lyRate, P.lyChorusDur, P.lyTail, sched.F.toFixed(3), sched.runs.map(r => r.a.toFixed(3) + "+" + r.d.toFixed(3)).join(",")].join("|");
  const sdiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };   // a - b, from -pi to pi
  function runOne(P, sd, sched) {   // sched: { runs: [{ a: start, d: length }] in seconds of the video, F: start of the last escape }
    const R0 = P.lyArena, BR = P.lyBall, V = Math.max(100, P.lySpeed), lim = R0 - BR, gap = P.lyGap * Math.PI / 180;
    const rot = (P.lyRot || 0) * Math.PI / 180, w0 = Math.abs(rot) > 0.02 ? rot : -0.2, rate = Math.max(10, P.lyRate), dc = Math.max(0.5, P.lyChorusDur), tail = P.lyTail || 0;
    const rE = R0 + OUT * BR, m = Math.asin(Math.min(0.9, BR / R0)), SEP = gap / 2 + m + 0.05, F = sched.F, plan = sched.runs;
    const rnd = mulberry32(sd >>> 0), W_OPTS = [w0];   // turning speeds to try for a ring: the usual one, then further and further from it (up to ~95 degrees a second)
    for (let k = 1; k <= 32; k++) for (const sg of [1, -1]) { const o = w0 + sg * k * 0.05; if (Math.abs(o) <= 1.65) W_OPTS.push(o); }
    // as in the reference, the edges of the openings are ragged like a sound wave: each ring's opening reaches a little
    // further or less far on each side (the two sides apart), changing from ring to ring with a slow wander under it.
    // The ball still goes through: on each side the opening reaches at least its own size plus a margin past it. Runs of
    // 5 to 20 rings turn at their own speed (65 to 135 % of the usual one): the wedge twists further out.
    const runsOf = (seed, lo, hi, val) => { const r = mulberry32(seed >>> 0), out = []; return j => { while (out.length <= j) { const len = lo + Math.floor(r() * (hi - lo + 1)), v = val(r); for (let i = 0; i < len; i++) out.push(v); } return out[j]; }; };
    // all the rings of one escape turn together with the first one (the one the ball is trapped in before it), give or
    // take 8 % by runs of 5 to 20 rings: the edge of the disc is part of the wedge, not a ring of its own
    const wVar = runsOf(sd * 22695477 + 1, 5, 20, r => 0.92 + 0.16 * r());
    let wE = w0; const ringW = j => wE * wVar(j);
    const amp = Math.max(0, gap / 2 - m - 0.07), edge = seed => { const r = mulberry32(seed >>> 0), out = []; let x = 0; return j => { while (out.length <= j) { x = 0.8 * x + (r() - 0.5) * 0.7; out.push(gap / 2 + amp * clamp(x + (r() - 0.5) * 0.55, -1, 1)); } return out[j]; }; };
    const gL = edge(sd * 69069 + 5), gU = edge(sd * 1103515245 + 9);   // how far the opening reaches before / after its centre
    const shut = (j, c, a) => { const d = sdiff(a, c); return d < -(gL(j) + m + 0.05) || d > gU(j) + m + 0.05; };   // solid at angle a, the opening centred on c
    const aT = [], aA = [], aW = [];
    const setRing = (j, t, a, w) => { if (aT[j] === undefined) { aT[j] = t; aA[j] = a; aW[j] = w; } };
    const h = 1 / FPS, SUB = 2, ds = h / SUB, maxF = Math.ceil((F + 30 + dc + tail) * FPS);
    const X = [], Y = [], C = [], E = [], hits = [];
    const a0 = rnd() * TAU, d0 = rnd() * lim * 0.4, dir = rnd() * TAU;
    let px = Math.cos(a0) * d0, py = Math.sin(a0) * d0, vx = Math.cos(dir) * V, vy = Math.sin(dir) * V;
    let mode = "in", c = 0, broken = 0, e = null, th0 = 0, vr = 0, vt = 0, tau = 0, back = -1, N = 0, nF = 0, jF = 0, Tf = null, zero = null, k = 0, cons = [], delay = 0;
    let ux = 0, uy = 0, p0x = 0, p0y = 0, dOut = 0, tOut = 0.05;
    for (let f = 0; f < maxF; f++) {
      const t0 = f * h;
      for (let s = 0; s < SUB; s++) {
        const t = t0 + s * ds;
        if (mode === "in" || mode === "back") {
          px += vx * ds; py += vy * ds; const r = Math.hypot(px, py);
          if (mode === "back") { if (r < lim - 2) mode = "in"; }
          else if (r >= lim) {
            // an escape that could not start before the next one is due is dropped (the times after it do not slide)
            while (k < plan.length && t > plan[k].a + 1 && (k + 1 < plan.length ? plan[k + 1].a : F) <= t + 0.3) k++;
            const nx = px / r, ny = py / r, a = Math.atan2(ny, nx), fin = k >= plan.length, want = fin ? F : plan[k].a;
            let w = null;
            if (t >= want - 0.25 && t > 0.3) {   // an escape is due: can this ring's opening be here now, and never have been where the ball touched it?
              // a speed close to the usual one first: further from it only if the escape is getting late (the whole wedge turns
              // at that speed: better a bounce later than a wedge that suddenly spins fast)
              const dev = 0.3 + 3 * Math.max(0, t - want);
              for (const o of W_OPTS) if (Math.abs(o - w0) <= dev && cons.every(q => shut(broken, a + o * (q.t - t), q.a))) { w = o; break; }
              if (w === null && t > want + 3) {   // (extreme settings only) the speed that touches the fewest of them
                let bestN = 1e9; for (const o of W_OPTS) { const nb = cons.filter(q => !shut(broken, a + o * (q.t - t), q.a)).length; if (nb < bestN) { bestN = nb; w = o; } }
              }
            }
            if (w !== null) {   // out it goes
              wE = w; setRing(broken, t, a, w); delay += Math.abs(t - want);
              mode = "out"; tau = 0; th0 = a; vr = vx * nx + vy * ny; vt = -vx * ny + vy * nx;
              // it goes on straight the way it was going and slows down (starting at its own speed), to stop OUT x its
              // radius beyond the edge of the disc: no turn when it goes out
              ux = vx / V; uy = vy / V; p0x = px; p0y = py; const pu = px * ux + py * uy;
              dOut = -pu + Math.sqrt(Math.max(0, pu * pu - (px * px + py * py) + rE * rE)); tOut = Math.max(0.03, dOut / V);
              e = { t0: t, j0: broken, kind: fin ? "chorus" : "drop", tEnd: fin ? 0 : t + plan[k].d }; k++;
              if (fin) { jF = broken; N = Math.ceil((jF + rate * 0.8 * dc) / 100) * 100; nF = N - jF; Tf = t; }
            } else {   // a real bounce off solid ring
              const dot = vx * nx + vy * ny; vx -= 2 * dot * nx; vy -= 2 * dot * ny; px = nx * lim; py = ny * lim; hits.push({ t, x: CX + px, y: CY + py }); cons.push({ t, a });
              const j = (rnd() - 0.5) * 8 * Math.PI / 180, cj = Math.cos(j), sj = Math.sin(j), wx = vx * cj - vy * sj, wy = vx * sj + vy * cj;
              if (wx * nx + wy * ny < -0.25 * V) { vx = wx; vy = wy; }
            }
          }
        }
        if (mode === "out") {
          tau += ds;
          const fin = e.kind === "chorus", go = dOut * (1 - Math.exp(-tau / tOut));
          px = p0x + ux * go; py = p0y + uy * go; const th = Math.atan2(py, px);
          if (fin) {   // the last escape: every ring left, faster and faster
            const q = Math.min(1, tau / dc); c = jF + nF * (0.3 * q + 0.9 * q * q * q) / 1.2;
            for (let j = broken; j < Math.min(N, Math.floor(c + 0.5)); j++) setRing(j, t, th, ringW(j));
            broken = Math.max(broken, Math.min(N, Math.floor(c + 0.5)));
            if (q >= 1) { for (let j = broken; j < N; j++) setRing(j, t, th, ringW(j)); c = N; broken = N; zero = t; mode = "done"; e.t1 = t; e.n = nF; E.push(e); }
          } else {
            c += rate * Math.max(0.35, vr / V) * ds;
            while (e && c >= broken + 0.5) {   // each ring it reaches: open where it is, until the escape has lasted its time
              if (t < e.tEnd) { setRing(broken, t, th, ringW(broken)); broken++; continue; }
              c = broken + 0.5; e.t1 = t; e.n = broken - e.j0; E.push(e); cons = [{ t, a: th }];   // solid here: back in
              // a real bounce off that ring: the way it was going, mirrored (and, only if that way would miss the disc from out
              // there, a little steeper)
              const rr = Math.hypot(px, py) || 1, nx = px / rr, ny = py / rr, tx = -ny, ty = nx, sMax = 0.8 * lim / Math.max(lim, rr);
              let ur = Math.abs(ux * nx + uy * ny), ut = ux * tx + uy * ty;
              if (Math.abs(ut) > sMax) { ut = Math.sign(ut) * sMax; ur = Math.sqrt(1 - sMax * sMax); }
              vx = (-ur * nx + ut * tx) * V; vy = (-ur * ny + ut * ty) * V; mode = "back"; back = t; e = null;
              hits.push({ t, x: CX + px, y: CY + py });
            }
          }
        }
        if (mode !== "out" && mode !== "done" && back >= 0) c = broken + Math.max(0, 0.5 - (t - back) / 0.15 * 0.5);   // the ring it hit settles back
      }
      X.push(px); Y.push(py); C.push(c);
      if (zero !== null && t0 >= zero + tail + 0.2) break;
    }
    if (zero === null) return sched.dbg ? { fail: true, k, mode, broken, c, E: E.length, hits: hits.length, cons: cons.length } : null;
    for (let j = 0; j < N; j++) setRing(j, Tf, th0, ringW(j));
    return { X: Float32Array.from(X), Y: Float32Array.from(Y), C: Float32Array.from(C), E, hits, N, jF, Tf, zero, gap, sd, delay,
      aT: Float32Array.from(aT.slice(0, N)), aA: Float32Array.from(aA.slice(0, N)), aW: Float32Array.from(aW.slice(0, N)),
      gL: Float32Array.from({ length: N }, (_, j) => gL(j)), gU: Float32Array.from({ length: N }, (_, j) => gU(j)) };
  }
  function runOf(P, sched) {
    const key = runKey(P, sched); let R = runs.get(key); if (R) return R;
    let best = null;
    for (let k = 0; k < 12; k++) {   // runs of other seeds: the one whose escapes start closest to their times
      const r = runOne(P, ((P.seed >>> 0) * 2654435761 + k * 40503 + 1) >>> 0, sched);
      if (r && (!best || r.delay < best.delay)) best = r;
      if (best && best.delay < 0.15 * (sched.runs.length + 1)) break;
    }
    if (!best) best = runOne(P, 7, { runs: [], F: sched.F });   // (safety: no run reached 0) the last escape alone
    if (runs.size > 40) runs.clear(); runs.set(key, best); return best;
  }

  /* ------------------------------------------------------------ the plan of the video: its escapes, where it ends */
  const RUN_MIN = 0.2, RUN_MAX = 20;   // s: shortest and longest escape
  const AUTO_MIN = 0.2, AUTO_MAX = 1.5;   // s: the escapes placed for the user are short, of random lengths; the long ones the user places with a click
  const INTRO = 2.5;                   // s: trapped at the start before the first escape (5.5 s in the reference: a bit long for a hook)
  const PAUSE_MIN = 2, PAUSE_MAX = 3.5;   // s: trapped between two escapes
  const found = new WeakMap();   // song -> its drops
  function dropsOf(M) {
    if (!M || !M.mono || M.dur < 20) return [];
    let d = found.get(M); if (!d) { d = findDrops(M.mono, M.sr); found.set(M, d); }
    return d;
  }
  const isSong = M => !!(M && M === lyUser && M.dur >= 20);
  const songKey = M => (isSong(M) ? (M.name || "song") + "|" + M.dur.toFixed(2) : "loop");
  /* the user's own timing, set on the timeline (see below): for one song, where the video starts in it, and each escape:
     { a: where it starts (seconds of the song), d: how long it lasts }. The last escape is always at the end of the video
     (its length: lyChorusDur). null = placed for the user. */
  const TKEY = "sl-timeline-v5";
  let edit = null;
  try { edit = JSON.parse(localStorage.getItem(TKEY) || "null"); } catch {}
  function setEdit(e, quiet) {
    edit = e; try { localStorage.setItem(TKEY, JSON.stringify(e)); } catch {}
    if (!quiet) onParamsChanged("slTimeline");
  }
  /* short escapes placed for the user between S and F (seconds of the song): escapes and pauses one after the other,
     drawn from the seed: trapped INTRO s, then AUTO_MIN to AUTO_MAX out, PAUSE_MIN to PAUSE_MAX in, and so on, up to 2 s
     before the last escape; a drop of the song close to the start of an escape: the escape starts on it */
  function shortRuns(seed, S, F, strong) {
    const rng = mulberry32(((seed >>> 0) * 9301 + 49297) >>> 0), runs = [];
    for (let t = S + INTRO; ;) {
      const d = AUTO_MIN + (AUTO_MAX - AUTO_MIN) * rng(); if (t + d > F - PAUSE_MIN) break;
      runs.push({ a: t, d }); t += d + PAUSE_MIN + (PAUSE_MAX - PAUSE_MIN) * rng();
    }
    for (const x of strong) { if (x.t < S || x.t > F) continue; let k = -1, g0 = 1.6; runs.forEach((r, i) => { const g = Math.abs(r.a - x.t); if (g < g0) { g0 = g; k = i; } }); if (k >= 0) runs[k].a = x.t; }
    return runs;
  }
  const api = window.SLMusic = { findDrops, DEFAULTS, plan: null, runOne, runOf };   // runOne / runOf: for the tests
  function plan(P) {
    const M = lyMusic(), L = Math.max(15, P.lyTarget || 45), dc = clamp(P.lyChorusDur || 3, END_MIN, END_MAX), tail = P.lyTail || 0;
    const dur = clamp(P.lyDropDur || 3, RUN_MIN, RUN_MAX), lead = L - dc - tail;   // lead: video time at which the last escape starts
    const song = isSong(M), drops = song ? dropsOf(M) : [], songLen = song ? M.dur : 0, key = songKey(M), mine = !!(edit && edit.key === key);
    const strong = drops.filter(d => d.s >= STRONG);
    let S = 0, runs = [];
    if (mine) {   // the user's own timing
      S = song ? clamp(edit.start || 0, 0, Math.max(0, songLen - lead)) : 0;
      runs = (edit.drops || []).map(x => ({ a: +x.a, d: clamp(+x.d || dur, RUN_MIN, RUN_MAX) }));
    } else {
      if (song && songLen > lead) {   // the last escape on the strongest drop that leaves the whole video before it (and its end inside the song)
        let best = -1e9;
        for (const d of drops) { const F = d.t - 0.1; if (F < lead - 1e-6 || F + dc + tail > songLen + 0.5) continue; if (d.s > best) { best = d.s; S = F - lead; } }
      }
      runs = shortRuns(P.seed, S, S + lead, strong);
    }
    const F = S + lead;
    // an escape starts 0.8 s into the video at the earliest, ends 0.6 s before the last one, and leaves 0.8 s after the one before it
    let last = -1e9; runs = runs.sort((x, y) => x.a - y.a).filter(x => { const ok = x.a >= S + 0.8 && x.a + x.d <= F - 0.6 && x.a > last + 0.8; if (ok) last = x.a + x.d; return ok; });
    const sched = { runs: runs.map(x => ({ a: +(x.a - S).toFixed(3), d: +x.d.toFixed(3) })), F: +lead.toFixed(3) }, R = runOf(P, sched);
    P.slSched = JSON.stringify(sched);   // the times go with the settings: the worker that measures the video has no song nor timeline
    P.lyStart = +S.toFixed(2); P.lyChorus = +(S + R.Tf).toFixed(2); P.lyDrops = ""; P.lyDropDur = dur; P.lyChorusDur = dc;
    P.lyTotal = P.lyCount = R.N; P.slRun = R.sd;
    P.slTimeline = mine ? JSON.stringify(edit) : "";
    api.plan = { songDrops: strong.map(d => d.t), strong, seed: P.seed, own: mine, start: S, end: F, drops: runs, song, songLen, key, L, lead, dc, tail, dur,
      found: R.E.filter(x => x.kind !== "chorus").map(x => ({ a: S + x.t0, d: x.t1 - x.t0 })), N: R.N, sched: P.slSched };
  }

  const baseParams = window.getParams;
  window.getParams = function () {
    const P = baseParams();
    if (!P.layers || api.off) return P;
    Object.assign(P, FIXED); P.slMusic = true;
    plan(P);
    return P;
  };

  /* ------------------------------------------------------------ the engine plays that run */
  const LS = LayerScriptSim.prototype, base = { planEscapes: LS.planEscapes, planBall: LS.planBall, ballAt: LS.ballAt, countAt: LS.countAt, offAt: LS.offAt };
  LS.planEscapes = function (pr) {
    if (!this.P.slMusic || this.lineMode) return base.planEscapes.call(this, pr);
    const sched = this.P.slSched ? JSON.parse(this.P.slSched) : (plan({ ...this.P }), JSON.parse(api.plan.sched));
    const R = this.slR = runOf(this.P, sched);
    this.E = R.E.map(e => ({ ...e, dur: e.t1 - e.t0 }));
    this.runs = this.E.map(e => [e.t0, e.t1, e.j0]);   // the music plays loud during these (and after 0)
    this.info = { tc: R.Tf, dc: R.zero - R.Tf, end: R.zero, left: R.N - R.jF, peak: 0, small: 0, drops: this.E.filter(e => e.kind === "drop").map(e => e.t0), warn: [] };
  };
  LS.planBall = function (pr) {
    if (!this.P.slMusic || this.lineMode) return base.planBall.call(this, pr);
    this.segs = []; this.hits = this.slR.hits;
  };
  const at = (A, t) => { const f = Math.max(0, t * FPS), i = Math.min(A.length - 1, Math.floor(f)), k = Math.min(1, f - i), j = Math.min(A.length - 1, i + 1); return A[i] + (A[j] - A[i]) * k; };
  LS.ballAt = function (t) {
    const R = this.slR; if (!R) return base.ballAt.call(this, t);
    return [CX + at(R.X, t), CY + at(R.Y, t)];
  };
  LS.countAt = function (t) { const R = this.slR; return R ? at(R.C, t) : base.countAt.call(this, t); };
  LS.offAt = function (j, t) {   // the start of ring j's opening: it turns steadily and is where the ball goes through it
    const R = this.slR; if (!R) return base.offAt.call(this, j, t);
    if (j >= R.N) return 0;
    return R.aA[j] + R.aW[j] * (t - R.aT[j]) - R.gL[j];
  };
  LS.gapW = function (j) { const R = this.slR; return R && j < R.N ? R.gL[j] + R.gU[j] : this.gap; };   // how wide ring j's opening is
  const baseOpen = LS.open;
  LS.open = function (j, phi, t) { if (!this.slR) return baseOpen.call(this, j, phi, t); const a = ((phi - this.offAt(j, t)) % TAU + TAU) % TAU; return a < this.gapW(j); };

  /* ------------------------------------------------------------ the look (drawn here instead of the engine's drawLayers) */
  function ringCol(rd, sim, j, t) {   // colours along the stack, drifting slowly outwards
    const P = sim.P;
    if (!rd.slCols || rd.slColKey !== [P.lyColA, P.lyColB, P.lyColC, P.lyRainbow].join()) { rd.slColKey = [P.lyColA, P.lyColB, P.lyColC, P.lyRainbow].join(); rd.slCols = Array.from({ length: 90 }, (_, k) => layerColor(P, k)); }
    const u = (((j - t * COLOUR_DRIFT) % COLOUR_ROUND) + COLOUR_ROUND) % COLOUR_ROUND;
    return rd.slCols[Math.min(89, Math.floor(u / COLOUR_ROUND * 90))];
  }
  function dust(rd, sim) {   // the white dust in the disc: denser near its edge
    if (rd.slDust && rd.slDustSeed === sim.P.seed) return rd.slDust;
    const r = mulberry32(((sim.P.seed >>> 0) * 31337 + 7) >>> 0), out = [];
    for (let i = 0; i < 170; i++) { const q = r(); out.push({ d: 1 - 0.55 * q * q, a: r() * TAU, s: 1 + 1.8 * r(), w: 1.5 + 4 * r(), p: r() * TAU }); }
    rd.slDustSeed = sim.P.seed; return (rd.slDust = out);
  }
  function hitsBefore(sim, t) { const H2 = sim.hits || []; let lo = 0, hi = H2.length; while (lo < hi) { const m = (lo + hi) >> 1; if (H2[m].t <= t) lo = m + 1; else hi = m; } return lo; }

  const baseDraw = window.drawLayers;
  window.drawLayers = function (rd, sim) {
    if (!sim.P.slMusic || sim.lineMode || sim.P.lyTunnel) return baseDraw(rd, sim);
    const g = rd.ctx, P = sim.P, t = sim.vt, R0 = sim.R0, sp = P.lySpace, fin = sim.zeroVT !== null ? t - sim.zeroVT : null;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.shadowBlur = 0;
    g.fillStyle = P.lyBg; g.fillRect(0, 0, W, H);
    // the ending: we fly out through the rings (they grow and fade), see endFx
    // (no camera punch when the ball goes out: it zoomed the ball too and bent its way for an instant)
    const esc = fin === null && sim.escAt ? sim.escAt(t) : null;
    const fade = fin === null ? 1 : Math.max(0, 1 - fin / 0.5), cy = CY + OY, zoom = fin === null ? 1 : 1 + 1.6 * fin * fin;
    if (fade > 0) {
      g.save(); g.translate(CX, cy); g.scale(zoom, zoom); g.translate(-CX, -CY); g.globalAlpha = fade;
      // the rings still standing, from the disc out to the corners of the picture
      const maxR = Math.hypot(CX, CY - OY) + 40, n = Math.min(sim.N, sim.broken + Math.ceil(P.lyPersp ? Math.log(maxR / R0) * R0 / sp : (maxR - R0) / sp) + 2);
      const base = Math.max(1.2, sp * (P.lyThick ?? 0.5)), speedLit = fin === null ? Math.max(0, Math.min(1, sim.glow || 0)) : 0;
      g.lineCap = "butt";
      for (let j = sim.broken; j < n; j++) {
        const r = lyRad(sim, j - sim.shift + 0.5); if (r < R0 - 2) continue;
        const o = sim.offAt(j, sim.t);
        const near = speedLit * Math.max(0, 1 - (j - sim.broken) / 28);   // while out, the rings it is about to break flash white as they rush by
        g.strokeStyle = near > 0.02 ? mixC(ringCol(rd, sim, j, t), "#ffffff", 0.75 * near) : ringCol(rd, sim, j, t); g.globalAlpha = fade * Math.min(1, 0.95 - 0.35 * Math.min(1, (r - R0) / 900) + 0.3 * near);
        g.lineWidth = Math.max(0.8, base * (P.lyPersp ? r / R0 : 1));
        g.beginPath(); g.arc(CX, CY, r, o + sim.gapW(j), o + sim.per); g.stroke();
      }
      // a soft glow around the disc, in the colour of the ring the ball is at
      g.globalCompositeOperation = "lighter"; g.globalAlpha = fade;
      const c0 = ringCol(rd, sim, Math.min(sim.N - 1, sim.broken), t), hg = g.createRadialGradient(CX, CY, R0, CX, CY, R0 + 360);
      hg.addColorStop(0, rgba(c0, 0.07)); hg.addColorStop(1, rgba(c0, 0));
      g.fillStyle = hg; g.beginPath(); g.arc(CX, CY, R0 + 360, 0, TAU); g.fill();
      g.globalCompositeOperation = "source-over";
      // the disc, its dust and its glowing white edge
      const dg = g.createRadialGradient(CX, CY, 0, CX, CY, R0); dg.addColorStop(0, mixHex(P.lyBg, "#ffffff", 0.05)); dg.addColorStop(1, mixHex(P.lyBg, "#ffffff", 0.02));
      g.fillStyle = dg; g.beginPath(); g.arc(CX, CY, R0, 0, TAU); g.fill();
      // as in the reference, the dust and the white edge light up while the ball is out (sim.glow: 0 trapped, 1 out)
      const lit = Math.max(0, Math.min(1, sim.glow || 0)); g.fillStyle = "#ffffff";
      for (const d of dust(rd, sim)) {
        const a = d.a + t * 0.05, rr = (R0 - 6) * d.d; g.globalAlpha = fade * (0.08 + 0.92 * lit) * (0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * d.w + d.p)));
        g.fillRect(CX + Math.cos(a) * rr - d.s / 2, CY + Math.sin(a) * rr - d.s / 2, d.s, d.s);
      }
      const edge = mixC(c0, "#ffffff", lit);
      g.globalAlpha = fade; g.strokeStyle = edge; g.lineWidth = 3 + 2 * lit; g.shadowColor = edge; g.shadowBlur = 10 + 10 * lit;
      // the edge is the ring the ball is in: drawn with its opening, which the ball goes out through
      if (sim.broken < sim.N) { const o = sim.offAt(sim.broken, sim.t); g.beginPath(); g.arc(CX, CY, R0 + 1, o + sim.gapW(sim.broken), o + sim.per); g.stroke(); }
      g.shadowBlur = 0;
      // the counter: big, white, solid
      g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 ${Math.round(R0 * 0.56)}px "Poppins", "Arial Black", sans-serif`;
      g.shadowColor = "rgba(0,0,0,0.45)"; g.shadowBlur = 10; g.fillStyle = "#ffffff"; g.fillText(String(sim.count()), CX, CY + R0 * 0.03); g.shadowBlur = 0;
      const nh = hitsBefore(sim, t), col = BALL_COLS[nh % BALL_COLS.length];
      if (fin === null) bounceFx(g, sim, t, nh);
      if (fin === null && esc) speedFx(g, sim, t, lit, Math.atan2(sim.ball.y - CY, sim.ball.x - CX), c0, false);
      // the ball: a short comet in its colour of the moment; out of the disc, a streak behind it (it is flying out)
      if (fin === null) {
        const b = sim.ball;
        // the streak lies along the way it came out (not towards the centre), and only while it is out
        if (esc) { const q0 = sim.ballAt(esc.t0 - 0.04), q1 = sim.ballAt(esc.t0), a = Math.atan2(q1[1] - q0[1], q1[0] - q0[0]), L = 110 * Math.min(1, (t - esc.t0) / 0.12) * Math.min(1, (esc.t1 - t) / 0.08 + 0.2), tg = g.createLinearGradient(b.x, b.y, b.x - Math.cos(a) * L, b.y - Math.sin(a) * L);
          tg.addColorStop(0, rgba(col, 0.85)); tg.addColorStop(1, rgba(col, 0)); g.strokeStyle = tg; g.lineCap = "round"; g.lineWidth = sim.BR * 1.6;
          g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - Math.cos(a) * L, b.y - Math.sin(a) * L); g.stroke(); }
        for (let i = 10; i >= 1; i--) { const q = sim.ballAt(Math.max(0, sim.t - i * 0.011)), k = 1 - i / 11; g.globalAlpha = 0.55 * Math.pow(k, 1.5); g.fillStyle = col; g.beginPath(); g.arc(q[0], q[1], sim.BR * (0.3 + 0.6 * k), 0, TAU); g.fill(); }
        g.globalAlpha = 1; g.shadowColor = col; g.shadowBlur = 22; g.fillStyle = col; g.beginPath(); g.arc(b.x, b.y, sim.BR, 0, TAU); g.fill();
        g.shadowBlur = 0; g.fillStyle = "rgba(255,255,255,0.9)"; g.beginPath(); g.arc(b.x, b.y, sim.BR * 0.5, 0, TAU); g.fill();
      }
      g.restore();
    }
    if (fin !== null) { endFx(rd, g, sim, fin, cy); if ((P.lyTail || 0) >= 2.5) outro(g, sim, fin, cy); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    rd.drawTexts(g, { ...P, ringColor: P.lyColA, rGlow: P.lyColC, bgColor: P.lyBg }, 1);
  };
  /* ------------------------------------------------------------ effects
     A bounce: a ring that grows from where the ball hit, a few sparks thrown back into the disc, and the stretch of the
     edge it hit lighting up, all gone in 0.45 s, in the ball's new colour. */
  function bounceFx(g, sim, t, nh) {
    const H2 = sim.hits || []; let i = nh - 1;
    for (; i >= 0 && t - H2[i].t < 0.45; i--) {
      const h = H2[i], a = t - h.t, k = a / 0.45, col = BALL_COLS[(i + 1) % BALL_COLS.length], dx = h.x - CX, dy = h.y - CY, ang = Math.atan2(dy, dx), r = mulberry32(i * 7919 + 13);
      g.save(); g.lineCap = "round";
      g.globalAlpha = 0.75 * Math.pow(1 - k, 1.3); g.strokeStyle = col; g.lineWidth = 3.5 * (1 - k) + 1; g.shadowColor = col; g.shadowBlur = 14;
      g.beginPath(); g.arc(h.x, h.y, sim.BR * 1.2 + 95 * Math.sqrt(k), 0, TAU); g.stroke();
      if (a < 0.28) { g.globalAlpha = 1 - a / 0.28; g.strokeStyle = "#ffffff"; g.lineWidth = 7; g.shadowColor = "#ffffff"; g.shadowBlur = 22; g.beginPath(); g.arc(CX, CY, sim.R0 + 1, ang - 0.22, ang + 0.22); g.stroke(); }
      g.shadowBlur = 0; g.fillStyle = col;
      for (let s = 0; s < 9; s++) {   // sparks, back into the disc, slowing down
        const d = ang + Math.PI + (r() - 0.5) * 2.2, v = 160 + 300 * r(), dist = v * a * (1 - 0.6 * k);
        g.globalAlpha = 0.9 * (1 - k); g.beginPath(); g.arc(h.x + Math.cos(d) * dist, h.y + Math.sin(d) * dist, 2.6 * (1 - 0.5 * k), 0, TAU); g.fill();
      }
      g.restore();
    }
  }
  /* Speed while the ball is out: light streaks rushing in towards the disc, thicker on the ball's side (the camera flies
     out with it). amt: 0 to 1; all: all round the disc (the ending). */
  function speedFx(g, sim, t, amt, th, col, all) {
    const R0 = sim.R0, far = Math.hypot(CX, CY) + 200;
    g.save(); g.lineCap = "round"; g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 64; i++) {
      const h1 = (i * 0.6180339887) % 1, h2 = (i * 0.7548776662) % 1, h3 = (i * 0.5698402910) % 1;
      const a = all || h3 < 0.25 ? h1 * TAU : th + (h1 - 0.5) * 2.4, u = (h2 + t * (1.4 + 1.2 * h3)) % 1, r = R0 + 25 + (1 - u) * (far - R0), len = (50 + 170 * h3) * amt * (0.4 + 0.6 * (1 - u));
      g.globalAlpha = Math.min(1, amt * 0.95 * Math.sin(Math.PI * u)); g.strokeStyle = h3 < 0.6 ? "#ffffff" : col; g.lineWidth = 2 + 2.5 * h2;
      g.beginPath(); g.moveTo(CX + Math.cos(a) * r, CY + Math.sin(a) * r); g.lineTo(CX + Math.cos(a) * (r + len), CY + Math.sin(a) * (r + len)); g.stroke();
    }
    g.restore();
  }
  /* The ending (lyTail s, 1 by default): a white flash, a burst of streaks all round, the ball shooting off out of the
     picture with a long trail, the rings and the disc rushing past (drawLayers scales them up as they fade), and the
     user's text popping in (lyEndText). */
  function endFx(rd, g, sim, fin, cy) {
    const P = sim.P, th = sim.zeroPos ? Math.atan2(sim.zeroPos[1] - CY, sim.zeroPos[0] - CX) : -Math.PI / 2, col = BALL_COLS[hitsBefore(sim, sim.zeroVT) % BALL_COLS.length];
    g.save(); g.setTransform(1, 0, 0, 1, 0, OY);
    if (fin < 0.7) speedFx(g, sim, sim.vt, 1 - fin / 0.7, th, ringCol(rd, sim, Math.max(0, sim.N - 1), sim.vt), true);
    const rb = sim.R0 + OUT * sim.BR + 2600 * fin * fin, bx = CX + Math.cos(th) * rb, by = CY + Math.sin(th) * rb, L = Math.min(rb - sim.R0, 120 + 900 * fin);
    if (rb < Math.hypot(CX, CY) + 400) {   // the ball shoots off
      const tg = g.createLinearGradient(bx, by, bx - Math.cos(th) * L, by - Math.sin(th) * L); tg.addColorStop(0, rgba(col, 0.95)); tg.addColorStop(1, rgba(col, 0));
      g.strokeStyle = tg; g.lineCap = "round"; g.lineWidth = sim.BR * 1.8; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx - Math.cos(th) * L, by - Math.sin(th) * L); g.stroke();
      g.shadowColor = col; g.shadowBlur = 26; g.fillStyle = col; g.beginPath(); g.arc(bx, by, sim.BR * 1.2, 0, TAU); g.fill(); g.shadowBlur = 0;
    }
    particles(rd, g, sim, fin, th, col);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (fin < 0.2) { g.globalAlpha = 0.6 * (1 - fin / 0.2); g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }   // the flash
    const txt = String(P.lyEndText || "").trim();
    if (txt) {   // the text pops in, a little too big, then settles
      const q = Math.max(0, Math.min(1, (fin - 0.08) / 0.32)), back = q <= 0 ? 0 : 1 + 2.7 * Math.pow(q - 1, 3) + 1.7 * Math.pow(q - 1, 2);
      if (q > 0) {
        let size = 150; g.font = `900 ${size}px "Poppins", "Arial Black", sans-serif`; const w = g.measureText(txt).width; if (w > W * 0.86) size = Math.floor(size * W * 0.86 / w);
        g.translate(CX, cy); g.scale(back, back); g.font = `900 ${size}px "Poppins", "Arial Black", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
        g.globalAlpha = Math.min(1, q * 3); g.lineJoin = "round"; g.lineWidth = size * 0.12; g.strokeStyle = "rgba(0,0,0,0.55)"; g.strokeText(txt, 0, 0);
        g.shadowColor = P.lyColA; g.shadowBlur = 34; g.fillStyle = "#ffffff"; g.fillText(txt, 0, 0);
      }
    }
    g.restore();
  }
  /* Particles flying in the air at the end: the last rings burst into glowing dust that flies out from all round the
     disc, slows down and drifts down, twinkling, in the colours of the rings; and a spray of sparks in the ball's colour
     that follows it out. Worked out from the time since 0 alone (the same picture every time, in the preview and the
     video). */
  function particles(rd, g, sim, fin, th, col) {
    const P = sim.P, R0 = sim.R0, r = mulberry32(((P.seed >>> 0) * 48271 + 11) >>> 0), cols = [P.lyColA, P.lyColB, P.lyColC, "#ffffff"], left = Math.max(0, Math.min(1, ((P.lyTail || 1) - fin) / 0.35));
    g.save(); g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 300; i++) {   // the dust of the rings
      const a = r() * TAU, r0 = R0 + 10 + 260 * r() * r(), v = 250 + 900 * r(), drag = 2.2 + 1.5 * r(), sz = 2.6 + 5.5 * r() * r(), c = cols[Math.floor(r() * 4)], tw = r() * TAU, delay = 0.12 * r();
      const tt = Math.max(0, fin - delay); if (tt <= 0) continue;
      const d = v * (1 - Math.exp(-drag * tt)) / drag, x = CX + Math.cos(a) * (r0 + d), y = CY + Math.sin(a) * (r0 + d) + 160 * tt * tt;
      g.globalAlpha = Math.min(1, tt / 0.05) * left * (0.55 + 0.45 * Math.sin(tw + fin * 18)); g.fillStyle = c;
      g.beginPath(); g.arc(x, y, sz, 0, TAU); g.fill();
    }
    const bx0 = CX + Math.cos(th) * (R0 + OUT * sim.BR), by0 = CY + Math.sin(th) * (R0 + OUT * sim.BR);
    for (let i = 0; i < 60; i++) {   // the sparks after the ball
      const a = th + (r() - 0.5) * 0.9, v = 600 + 1500 * r(), drag = 3 + 2 * r(), sz = 2.5 + 3.5 * r(), delay = 0.15 * r();
      const tt = Math.max(0, fin - delay); if (tt <= 0) continue;
      const d = v * (1 - Math.exp(-drag * tt)) / drag, x = bx0 + Math.cos(a) * d, y = by0 + Math.sin(a) * d + 220 * tt * tt;
      g.globalAlpha = Math.min(1, tt / 0.04) * left * Math.max(0, 1 - tt / 0.9); g.fillStyle = i % 3 ? col : "#ffffff";
      g.beginPath(); g.arc(x, y, sz, 0, TAU); g.fill();
    }
    g.restore();
  }
  const rgbOf = c => { const m = String(c).match(/^#?([0-9a-f]{6})$/i); if (m) { const v = parseInt(m[1], 16); return [v >> 16, (v >> 8) & 255, v & 255]; } const q = String(c).match(/\d+(\.\d+)?/g) || [255, 255, 255]; return q.slice(0, 3).map(Number); };
  const mixC = (a, b, k) => { const x = rgbOf(a), y = rgbOf(b); return "rgb(" + x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(",") + ")"; };   // "#hex" or "rgb()"
  const rgba = (c, a) => {   // "#rrggbb" or "rgb(r,g,b)" (what the engine's mixHex gives) with see-through a
    const m = String(c).match(/^#?([0-9a-f]{6})$/i); if (m) { const v = parseInt(m[1], 16); return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`; }
    const q = String(c).match(/\d+(\.\d+)?/g); return q && q.length >= 3 ? `rgba(${q[0]},${q[1]},${q[2]},${a})` : `rgba(255,255,255,${a})`;
  };

  /* ------------------------------------------------------------ the end: a round visualiser of the song */
  const FN = 2048, BARS = 64, fftRe = new Float64Array(FN), fftIm = new Float64Array(FN), hann = new Float64Array(FN).map((_, i) => 0.5 - 0.5 * Math.cos(TAU * i / (FN - 1)));
  const rev = new Uint16Array(FN); for (let i = 0, j = 0; i < FN; i++) { rev[i] = j; let b = FN >> 1; while (j & b) { j ^= b; b >>= 1; } j |= b; }
  function fft() {   // in place, on fftRe / fftIm
    for (let i = 0; i < FN; i++) { const j = rev[i]; if (j > i) { let x = fftRe[i]; fftRe[i] = fftRe[j]; fftRe[j] = x; x = fftIm[i]; fftIm[i] = fftIm[j]; fftIm[j] = x; } }
    for (let len = 2; len <= FN; len <<= 1) {
      const a = -TAU / len, wr = Math.cos(a), wi = Math.sin(a), h = len >> 1;
      for (let i = 0; i < FN; i += len) { let cr = 1, ci = 0; for (let k = 0; k < h; k++) { const p = i + k, q = p + h, tr = fftRe[q] * cr - fftIm[q] * ci, ti = fftRe[q] * ci + fftIm[q] * cr; fftRe[q] = fftRe[p] - tr; fftIm[q] = fftIm[p] - ti; fftRe[p] += tr; fftIm[p] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
    }
  }
  function spectrum(M, ts) {   // BARS values 0..1 (low notes first) around ts seconds of the song: three windows, averaged
    const out = new Float64Array(BARS), L = M.mono.length, sr = M.sr;
    for (let w = 0; w < 3; w++) {
      const i0 = Math.floor((ts - w * 0.02) * sr) - FN;
      for (let i = 0; i < FN; i++) { fftRe[i] = M.mono[(((i0 + i) % L) + L) % L] * hann[i]; fftIm[i] = 0; }
      fft();
      for (let b = 0; b < BARS; b++) {
        const f0 = 45 * Math.pow(9000 / 45, b / BARS), f1 = 45 * Math.pow(9000 / 45, (b + 1) / BARS), k0 = Math.max(1, Math.floor(f0 / sr * FN)), k1 = Math.max(k0 + 1, Math.ceil(f1 / sr * FN));
        let m = 0; for (let k = k0; k < k1; k++) m = Math.max(m, Math.hypot(fftRe[k], fftIm[k]));
        out[b] += clamp((20 * Math.log10(m * 4 / FN + 1e-9) + 62) / 56, 0, 1) / 3;
      }
    }
    // a little smoother from bar to bar, and the loudest bar of the moment near full length (quiet songs too)
    const sm = out.map((x, b) => 0.25 * (out[b - 1] ?? x) + 0.5 * x + 0.25 * (out[b + 1] ?? x)); let mx = 0; for (const x of sm) mx = Math.max(mx, x);
    const k = 0.95 / Math.max(0.4, mx); return sm.map(x => Math.min(1, x * k));
  }
  function outro(g, sim, fin, cy) {
    const P = sim.P, M = lyMusic(), a = Math.min(1, Math.max(0, (fin - 0.9) / 0.5)) * Math.min(1, Math.max(0, (P.lyTail - fin) / 1.5));   // after the exit (endFx)
    if (a <= 0 || !M || !M.mono) return;
    const ts = ((P.lyStart || 0) + sim.vt) % M.dur, v = spectrum(M, ts), Rv = sim.R0 * 0.98;
    g.save(); g.globalAlpha = a; g.lineCap = "butt"; g.lineWidth = 5;
    for (let b = 0; b < BARS; b++) for (const s of [1, -1]) {   // the low notes at the top, the high ones at the bottom, the same on both sides
      const ang = -Math.PI / 2 + s * (b + 0.5) / BARS * Math.PI, len = 10 + 170 * Math.pow(v[b], 1.3), c = mixHex(P.lyColA, P.lyColC, Math.sin((b + 0.5) / BARS * Math.PI));
      g.strokeStyle = c; g.shadowColor = c; g.shadowBlur = 8;
      g.beginPath(); g.moveTo(CX + Math.cos(ang) * (Rv + 6), cy + Math.sin(ang) * (Rv + 6)); g.lineTo(CX + Math.cos(ang) * (Rv + 6 + len), cy + Math.sin(ang) * (Rv + 6 + len)); g.stroke();
    }
    // the wavy white circle: the sound wave of the moment, wrapped round
    const i0 = Math.floor(ts * M.sr) - 4800, Lm = M.mono.length, NP = 120, wv = new Float64Array(NP);
    for (let k = 0; k < NP; k++) { let s = 0; for (let q = 0; q < 40; q++) s += M.mono[(((i0 + k * 40 + q) % Lm) + Lm) % Lm]; wv[k] = s / 40; }
    const wave = k => { k = ((k % NP) + NP) % NP; return 0.25 * wv[(k + NP - 1) % NP] + 0.5 * wv[k] + 0.25 * wv[(k + 1) % NP]; };   // smoothed, and closed on itself
    g.strokeStyle = "#ffffff"; g.shadowColor = "#ffffff"; g.shadowBlur = 10; g.lineWidth = 3; g.beginPath();
    for (let k = 0; k <= NP; k++) {
      const ang = -Math.PI / 2 + k / NP * TAU, r = Rv - 16 + clamp(wave(k) * 110, -30, 30);
      const x = CX + Math.cos(ang) * r, y = cy + Math.sin(ang) * r; if (k) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.stroke(); g.restore();
  }

  /* ------------------------------------------------------------ the music at the end
     It used to stop dead when the video ended (in the preview a click, and a sharp cut in the video): over the ending it
     now fades out, and in the preview it is ramped down instead of being cut. */
  const endGain = (sim, t) => {   // 1, then down to 0 over the last 0.8 s of the ending (or all of it, if shorter)
    if (sim.zeroVT === null || !sim.P.slMusic) return 1;
    const tail = sim.P.lyTail || 0, len = Math.min(0.8, tail), left = sim.zeroVT + tail - t;
    if (len <= 0) return 1; const u = Math.max(0, Math.min(1, left / len)); return u * u * (3 - 2 * u);
  };
  if (typeof mixLayersAudio === "function") {
    const baseMix = mixLayersAudio;
    window.mixLayersAudio = function (sim, sr) {
      const L = baseMix(sim, sr); if (!sim.P.slMusic || sim.zeroVT === null) return L;
      for (let i = Math.max(0, Math.floor(sim.zeroVT * sr)); i < L.length; i++) L[i] *= endGain(sim, i / sr);
      return L;
    };
  }
  if (typeof layersLive === "function") {
    /* the preview's music, played here for Music: as the engine's (two copies of the song, the clear one loud while the
       ball is out, the other one quiet while it is trapped), but it never cuts the sound dead. The engine started the
       song again whenever the preview fell 0.3 s behind it, a click each time, and the ending (the heaviest moment to
       draw) made it happen right on the last escape: here a gap is caught up only if it reaches 0.3 s before 0 and
       1.5 s after it, and the old copies fade out in 40 ms instead of stopping. */
    const baseLive = layersLive;
    const fadeStop = () => {
      if (!lyLive) return; const L = lyLive, now = audioCtx.currentTime; lyLive = null;
      try { for (const gn of [L.ga, L.gb]) { gn.gain.cancelScheduledValues(now); gn.gain.setValueAtTime(gn.gain.value, now); gn.gain.linearRampToValueAtTime(0, now + 0.04); } L.a.stop(now + 0.06); L.b.stop(now + 0.06); } catch {}
    };
    // the engine's own stop (pause, a move in the video, the end): the same fade, not a cut
    if (typeof lyStop === "function") { const baseStop = lyStop; window.lyStop = function () { if (lyLive && audioCtx) fadeStop(); else baseStop(); }; }
    window.layersLive = function (sim) {
      if (!sim.P.slMusic) return baseLive(sim);
      if (muted || !audioCtx || sim.done) { fadeStop(); return; }
      const P = sim.P, M = lyMusic(), want = (sim.vt + (P.lyStart || 0)) % M.dur, rate = +(($("playSpeed") || {}).value) || 1;
      if (!M.buf) { M.buf = audioCtx.createBuffer(1, M.mono.length, M.sr); M.buf.copyToChannel(M.mono, 0); }
      if (lyLive) {
        const pos = (((audioCtx.currentTime - lyLive.t0) * rate + lyLive.off) % M.dur + M.dur) % M.dur, d = Math.abs(pos - want), drift = Math.min(d, M.dur - d), tol = sim.zeroVT !== null ? 1.5 : 0.3;
        if (lyLive.M !== M || lyLive.rate !== rate || drift > tol) fadeStop();
      }
      if (!lyLive) {
        const mk = () => { const s = audioCtx.createBufferSource(); s.buffer = M.buf; s.loop = true; s.playbackRate.value = rate; return s; };
        const a = mk(), b = mk(), ga = audioCtx.createGain(), gb = audioCtx.createGain(), f1 = audioCtx.createBiquadFilter(), f2 = audioCtx.createBiquadFilter();
        f1.type = f2.type = "lowpass"; ga.gain.value = 0; gb.gain.value = 0;
        a.connect(ga).connect(audioCtx.destination); b.connect(f1).connect(f2).connect(gb).connect(audioCtx.destination);
        a.start(0, want); b.start(0, want);
        lyLive = { a, b, ga, gb, f1, f2, M, rate, t0: audioCtx.currentTime, off: want };
      }
      const c = sim.breaking() ? 1 : 0, k = endGain(sim, sim.vt), now = audioCtx.currentTime;
      lyLive.f1.frequency.value = lyLive.f2.frequency.value = Math.min(P.lyMuffle, audioCtx.sampleRate * 0.45);
      lyLive.ga.gain.setTargetAtTime(c * P.lyVol * k, now, 0.03); lyLive.gb.gain.setTargetAtTime((1 - c) * P.lyLowVol * P.lyVol * k, now, 0.03);
    };
  }


  /* ------------------------------------------------------------ a new song */
  {
    // the engine reads a new song but does not start the video again (its plan did not depend on the song): here it does
    const file = $("lyFile");
    if (file) file.addEventListener("change", () => {
      const was = lyUser; let n = 0;
      const wait = setInterval(() => { if (lyUser !== was || ++n > 200) { clearInterval(wait); if (lyUser !== was) onParamsChanged("lyFile"); } }, 100);
    });
    const lv = $("lyLowVol"); if (lv) { lv.min = 0; lv.max = 1; }
    // wider openings and faster balls: so many bounces in a pause that no turning speed keeps every one of them off the
    // opening (measured on 2026-12-04: up to 50 degrees and 1200 px/s, every bounce of 144 test videos is on solid ring)
    const lg = $("lyGap"); if (lg) lg.max = 50;
    const ls = $("lySpeed"); if (ls) ls.max = 1200;
  }

  /* ------------------------------------------------------------ the timeline: the song, the video, its escapes, its end
     Top strip: the whole song (its loudness), the video as a band (drag it to pick the part of the song), the drops found
     as small yellow marks. Big strip: the video, and 8 s after it. Each teal block: an escape (the ball breaks layers,
     the music is loud); between them the ball is trapped (the music is quiet). A click adds an escape there; drag an
     escape to move it, drag its right edge to make it longer or shorter, click it to remove it. The ball starts it at
     its first bounce from 0.25 s before (see runOne). The red flag: the last escape, that breaks every layer left (drag
     it); the right edge of the red block: how long that last escape lasts. The ruler at the bottom: click or
     drag to move the preview there (the music plays from there with Play). Wheel or + / -: zoom; drag the empty strip
     to move along when zoomed in. */
  const COL = { band: "rgba(255,210,63,0.35)", bandLine: "#ffd23f", drop: "#ffd23f", esc: "#5fe3d0", fin: "#ff6b8a", wave: "rgba(236,235,245,0.75)", dim: "rgba(154,151,179,0.45)" };
  const envCache = new WeakMap();
  function env(M, t0, t1, n) {   // loudness between t0 and t1 (seconds of the song, looped), n values
    const e = new Float32Array(n); if (!M || !M.mono || !M.mono.length || n < 1) return e;
    const L = M.mono.length, a0 = t0 * M.sr, per = (t1 - t0) * M.sr / n, step = Math.max(1, Math.floor(per / 24));
    for (let i = 0; i < n; i++) { let m = 0; for (let k = Math.floor(a0 + i * per), b = Math.max(k + 1, Math.floor(a0 + (i + 1) * per)); k < b; k += step) { const v = Math.abs(M.mono[((k % L) + L) % L]); if (v > m) m = v; } e[i] = m; }
    return e;
  }
  const ESC_MAX = RUN_MAX, END_MIN = 1.5, END_MAX = 15, RUL = 24;
  function timeline() {
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === "button") e.type = "button"; return e; };
    const box = mk("div", "sl-tl"), cv = mk("canvas"), tip = mk("p", "sl-hint");
    cv.setAttribute("aria-label", "Timeline of the video: escapes, pauses and the end");
    const bar = mk("div", "line"), play = mk("button", "sl-btn small", "Play"), zOut = mk("button", "sl-btn small", "−"), zIn = mk("button", "sl-btn small", "+"), zAll = mk("button", "sl-btn small", "Whole video"), zLbl = mk("span", "sl-hint");
    zOut.setAttribute("aria-label", "Zoom out"); zIn.setAttribute("aria-label", "Zoom in");
    const row = mk("div", "line"), auto = mk("button", "sl-btn small", "Place short escapes for me"), clear = mk("button", "sl-btn small", "Remove the escapes");
    bar.append(play, zOut, zIn, zAll, zLbl); row.append(auto, clear); box.append(bar, cv, tip, row);
    let drag = null, zoom = 1, v0 = 0;   // zoom of the big strip, and the second of the video at its left edge
    const span = p => p.L + 4;   // the video, and a little of the song after its end (dark)
    const mine = (p, d) => ({ key: p.key, start: d ? d.start : p.start, drops: (d ? d.drops : p.drops).map(x => ({ a: +x.a.toFixed(3), d: +x.d.toFixed(2) })) });
    const view = p => { const full = span(p), w = full / zoom; v0 = Math.max(0, Math.min(full - w, v0)); return { full, w }; };
    const setZoom = (z, at) => { const p = api.plan; if (!p) return; const { w: w0 } = view(p), x = at ?? 0.5, t0 = v0 + x * w0; zoom = Math.max(1, Math.min(40, z)); const { w: w1 } = view(p); v0 = t0 - x * w1; view(p); };
    play.addEventListener("click", () => { const b = $("btnPlay"); if (b) b.click(); });
    zIn.addEventListener("click", () => setZoom(zoom * 1.6)); zOut.addEventListener("click", () => setZoom(zoom / 1.6)); zAll.addEventListener("click", () => { zoom = 1; v0 = 0; });
    // short escapes all along the part of the song chosen with the yellow band (the band stays where it is); each click
    // draws other ones
    let placed = 0;
    auto.addEventListener("click", () => { const p = api.plan; if (!p) return; placed++; setEdit({ key: p.key, start: p.start, drops: shortRuns(p.seed * 31 + placed, p.start, p.end, p.strong).map(x => ({ a: +x.a.toFixed(3), d: +x.d.toFixed(2) })) }); });
    clear.addEventListener("click", () => { const p = api.plan; if (p) setEdit({ ...mine(p), drops: [] }); });
    const fmt = (s, dec) => { const neg = s < 0; s = Math.abs(s); const m = Math.floor(s / 60), r = s - m * 60; return (neg ? "-" : "") + m + ":" + (dec ? r.toFixed(1).padStart(4, "0") : String(Math.floor(r + 1e-6)).padStart(2, "0")); };
    const secs = s => (Math.round(s * 10) / 10).toFixed(1) + " s";
    function geo() {   // positions: X(t) for a time t of the song; Tv(x): the second of the video at x
      const p = api.plan, w = cv.clientWidth, h = cv.clientHeight, OV = p.song ? 30 : 0, { w: vw } = view(p), d = drag || {}, S = d.start ?? p.start;
      return { p, w, h, OV, top: OV + 4, bot: h - RUL, vw, S, X: t => (t - S - v0) / vw * w, Tv: x => v0 + x / w * vw };
    }
    function draw() {
      const p = api.plan; if (!p) return;
      const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      // while it plays, the view follows the preview
      const ph = drag && drag.mode === "seek" ? drag.ph : (typeof sim !== "undefined" && sim && sim.isLayers ? sim.vt : 0);
      if (!drag && zoom > 1 && playing) { const { w: vw } = view(p); if (ph > v0 + vw * 0.92 || ph < v0) v0 = ph - vw * 0.08; }
      const G = geo(), { OV, top, bot, vw, S, X, Tv } = G, d = drag || {}, L = d.L ?? p.L, dc = d.dc ?? p.dc, F = S + (L - dc - p.tail), drops = d.drops ?? p.drops, M = lyMusic();
      const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      g.font = "600 11px Montserrat, system-ui, sans-serif"; g.textBaseline = "top";
      if (p.song) {   // the whole song, the video as a band (and, zoomed in, the part shown below), the drops found
        let e = envCache.get(M); if (!e || e.w !== Math.floor(w)) { e = env(M, 0, M.dur, Math.floor(w)); let mx = 1e-6; for (const v of e) mx = Math.max(mx, v); for (let i = 0; i < e.length; i++) e[i] /= mx; e.w = Math.floor(w); e.mx = mx; envCache.set(M, e); }
        g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, 0, w, OV - 4);
        g.fillStyle = COL.dim; for (let i = 0; i < e.length; i++) { const a = e[i] * (OV - 10) / 2; g.fillRect(i, (OV - 4) / 2 - a, 1, Math.max(1, 2 * a)); }
        const XO = t => t / M.dur * w;
        g.fillStyle = COL.band; g.fillRect(XO(S), 0, Math.max(3, XO(L)), OV - 4); g.strokeStyle = COL.bandLine; g.lineWidth = 1.5; g.strokeRect(XO(S) + 0.75, 0.75, Math.max(3, XO(L)) - 1.5, OV - 5.5);
        if (zoom > 1) { g.strokeStyle = "#ffffff"; g.lineWidth = 1.5; g.strokeRect(XO(S + v0) + 0.75, 2, Math.max(2, XO(vw)) - 1.5, OV - 8); }
        g.fillStyle = COL.drop; for (const t of p.songDrops) { const x = XO(t); g.beginPath(); g.moveTo(x - 4, OV - 4); g.lineTo(x + 4, OV - 4); g.lineTo(x, OV - 10); g.fill(); }
      }
      g.fillStyle = "rgba(255,255,255,0.04)"; g.fillRect(0, top, w, bot - top);
      // the music of what is shown
      const mid = (top + bot) / 2 + 6, e2 = env(M, S + v0, S + v0 + vw, Math.floor(w)); let mx = p.song && envCache.get(M) ? envCache.get(M).mx : 1e-6; if (!p.song) for (const v of e2) mx = Math.max(mx, v);
      g.fillStyle = COL.wave; for (let i = 0; i < e2.length; i++) { const a = Math.min(1, e2[i] / mx) * (bot - top - 26) / 2; g.fillRect(i, mid - a, 1, Math.max(1, 2 * a)); }
      if (p.song) { g.fillStyle = COL.drop; for (const t of p.songDrops) { const x = X(t); if (x < -6 || x > w + 6) continue; g.beginPath(); g.moveTo(x - 5, top); g.lineTo(x + 5, top); g.lineTo(x, top + 8); g.fill(); } }
      const grip = (x, col) => { g.fillStyle = col; g.fillRect(x - 3, mid - 14, 6, 28); g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(x - 1, mid - 8, 2, 16); };
      // the escapes: a block from where the ball goes out to where it comes back, with a grip on its right edge
      for (const q of drops) {
        const x0 = X(q.a), x1 = X(q.a + q.d); if (x1 < -8 || x0 > w + 8) continue;
        g.fillStyle = "rgba(95,227,208,0.28)"; g.fillRect(x0, top + 12, x1 - x0, bot - top - 12);
        g.fillStyle = COL.esc; g.fillRect(x0 - 1.5, top + 12, 3, bot - top - 12); g.beginPath(); g.arc(x0, top + 12, 6, 0, Math.PI * 2); g.fill();
        grip(x1, COL.esc);
      }
      // the end: the red flag where the last escape starts, its length (grip), the music after it, then the end of the video
      const xf = X(F), xe = X(F + dc), xv = X(S + L);
      g.fillStyle = "rgba(255,107,138,0.25)"; g.fillRect(xf, top + 12, Math.max(2, xe - xf), bot - top - 12);
      g.fillStyle = COL.fin; g.fillRect(xf - 1.5, top + 2, 3, bot - top - 2); g.beginPath(); g.moveTo(xf, top + 2); g.lineTo(xf + 18, top + 9); g.lineTo(xf, top + 16); g.closePath(); g.fill();
      grip(xe, COL.fin);
      g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(Math.max(0, xv), top, w - Math.max(0, xv), bot - top);
      // the ruler: seconds of the video; click or drag it to move the preview
      g.fillStyle = "rgba(0,0,0,0.3)"; g.fillRect(0, bot, w, RUL);
      const st = vw <= 4 ? 0.5 : vw <= 10 ? 1 : vw <= 24 ? 2 : vw <= 50 ? 5 : 10;
      g.fillStyle = "rgba(236,235,245,0.6)";
      for (let s = Math.ceil(v0 / st) * st; s <= v0 + vw; s += st) { const x = (s - v0) / vw * w; g.fillRect(x, bot, 1, 5); if (x < w - 24) { g.textAlign = x < 4 ? "left" : "center"; g.fillText(fmt(s, st < 1), Math.max(2, x), bot + 8); } }
      const xp = (ph - v0) / vw * w;
      if (xp >= -2 && xp <= w + 2) { g.fillStyle = "#ffffff"; g.fillRect(xp - 1, top, 2, bot - top + RUL); g.beginPath(); g.moveTo(xp - 6, h); g.lineTo(xp + 6, h); g.lineTo(xp, h - 9); g.fill(); }
      if (d.label) { g.font = "700 12px Montserrat, system-ui, sans-serif"; g.textAlign = "center"; g.fillStyle = "#ffffff"; g.fillText(d.label, Math.max(60, Math.min(w - 60, d.lx)), top + 18); }
      play.textContent = playing ? "Pause" : "Play";
      zLbl.textContent = zoom > 1.01 ? "zoom ×" + (zoom < 10 ? zoom.toFixed(1) : Math.round(zoom)) : "";
      zOut.disabled = zoom <= 1.001; zAll.disabled = zoom <= 1.001;
      tip.textContent = (p.song ? "Top: your whole song (yellow marks: its drops); drag the band to pick the part of the song. " : "")
        + "Teal: the ball escapes and the music plays loud; between them it is trapped and the music goes quiet. Click to add an escape, drag it to move it, drag its right edge to change how long it lasts, click it to remove it. Red flag: the last escape, which breaks every layer left; its right edge: how long it lasts. Bottom ruler: click or drag to listen from there. Mouse wheel or + / −: zoom.";
    }
    const at = ev => { const r = cv.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
    function hit(G, x, y) {   // what is under the pointer
      const { p, OV, bot, X } = G, F = G.S + p.lead;
      if (p.song && y < OV) return { mode: "band" };
      if (y >= bot) return { mode: "seek" };
      if (Math.abs(x - X(F + p.dc)) <= 9) return { mode: "dc" };
      if (Math.abs(x - X(F)) <= 11) return { mode: "flag" };
      let i = p.drops.findIndex(q => Math.abs(x - X(q.a + q.d)) <= 9); if (i >= 0) return { mode: "len", i };
      i = p.drops.findIndex(q => x >= X(q.a) - 9 && x <= X(q.a + q.d)); if (i >= 0) return { mode: "esc", i };
      return { mode: "empty" };
    }
    cv.addEventListener("pointerdown", ev => {
      if (!api.plan) return;
      const G = geo(), { p, w, Tv } = G, { x, y } = at(ev), h = hit(G, x, y);
      drag = { ...h, x0: x, moved: false, start: p.start, L: p.L, dc: p.dc, drops: p.drops.map(q => ({ ...q })), v00: v0 };
      if (h.mode === "band") { const t = x / w * p.songLen; drag.s0 = p.start; if (t < p.start || t > p.start + p.L) { drag.s0 = drag.start = Math.max(0, Math.min(p.songLen - p.L, t - p.L / 2)); drag.moved = true; } }
      if (h.mode === "seek") { drag.ph = Math.max(0, Math.min(p.L, Tv(x))); drag.moved = true; }
      if (h.mode === "esc" || h.mode === "len") drag.q0 = { ...p.drops[h.i] };
      if (h.mode === "empty") drag.t = p.start + Tv(x);
      try { cv.setPointerCapture(ev.pointerId); } catch {} ev.preventDefault(); draw();
    });
    cv.addEventListener("pointermove", ev => {
      const { x, y } = at(ev);
      if (!drag) {
        if (!api.plan) return; const m = hit(geo(), x, y).mode;
        cv.style.cursor = m === "band" ? "grab" : m === "empty" ? (zoom > 1 ? "grab" : "copy") : m === "seek" ? "col-resize" : "ew-resize"; return;
      }
      const G = geo(), { p, w, vw, Tv } = G, d = drag, S = d.start, dx = (x - d.x0) / w * vw, tAt = S + Tv(x);
      if (Math.abs(x - d.x0) > 4) d.moved = true; if (!d.moved) return;
      const F = S + (d.L - d.dc - p.tail);
      if (d.mode === "band") d.start = Math.max(0, Math.min(p.songLen - p.L, d.s0 + (x - d.x0) / w * p.songLen));
      else if (d.mode === "seek") d.ph = Math.max(0, Math.min(p.L, Tv(x)));
      else if (d.mode === "empty") { if (zoom > 1) { v0 = d.v00 - dx; view(p); } }
      else if (d.mode === "flag") {   // the video gets longer or shorter with the flag; the end keeps its length
        const Fn = Math.max(S + 3, Math.min(S + 120 - d.dc - p.tail, tAt)); d.L = Fn - S + d.dc + p.tail; d.label = "last escape at " + fmt(Fn - S, true); d.lx = x;
      } else if (d.mode === "dc") {   // how long the end lasts; the flag stays where it is
        d.dc = Math.max(END_MIN, Math.min(END_MAX, tAt - F)); d.L = F - S + d.dc + p.tail; d.label = "the last escape lasts " + secs(d.dc); d.lx = x;
      }
      else if (d.mode === "esc") { const q = d.drops[d.i]; q.a = Math.max(S + 0.8, d.q0.a + dx); d.label = "escapes at " + fmt(q.a - S, true); d.lx = x; }
      else if (d.mode === "len") { const q = d.drops[d.i]; q.d = Math.max(RUN_MIN, Math.min(ESC_MAX, tAt - q.a)); d.label = "escapes for " + secs(q.d); d.lx = x; }
      draw();
    });
    const end = () => {
      const d = drag; drag = null; if (!d || !api.plan) return;
      const p = api.plan, m = mine(p, d);
      if (d.mode === "band" && d.moved) setEdit(m);
      else if (d.mode === "seek") { if (typeof window.seek === "function") window.seek(d.ph); }
      else if (d.mode === "flag" && d.moved) { const F = d.start + d.L - d.dc - p.tail; m.drops = m.drops.filter(q => q.a + q.d <= F - 0.6); setEdit(m, true); $("lyTarget").value = d.L.toFixed(1); onParamsChanged("lyTarget"); }
      else if (d.mode === "dc" && d.moved) { setEdit(m, true); $("lyChorusDur").value = d.dc.toFixed(1); $("lyTarget").value = d.L.toFixed(1); onParamsChanged("lyChorusDur"); }
      else if ((d.mode === "esc" || d.mode === "len") && d.moved) setEdit(m);
      else if (d.mode === "esc" || d.mode === "len") { m.drops.splice(d.i, 1); setEdit(m); }   // a click on an escape removes it
      else if (d.mode === "empty" && !d.moved) { m.drops.push({ a: Math.max(p.start + 0.8, d.t), d: p.dur }); setEdit(m); }
      draw();
    };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", () => { drag = null; draw(); });
    cv.addEventListener("wheel", ev => {   // zoom around the pointer (sideways: move along)
      if (!api.plan) return; ev.preventDefault();
      const { x } = at(ev), w = cv.clientWidth || 1;
      if (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) || ev.shiftKey) { const { w: vw } = view(api.plan); v0 += (ev.deltaX || ev.deltaY) / w * vw; view(api.plan); }
      else setZoom(zoom * (ev.deltaY < 0 ? 1.25 : 0.8), x / w);
      draw();
    }, { passive: false });
    (function loop() { if (!box.isConnected && box.dataset.on) return; if (box.isConnected) { box.dataset.on = 1; draw(); } requestAnimationFrame(loop); })();
    return box;
  }
  api.timeline = timeline;
})();
