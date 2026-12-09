// Solid collisions for the studio. Loaded after the Atelier engine and plugged into it from the outside:
// the engine's own code is not changed.
//
// Two things made balls pass through the metal:
//   1. The engine moves the balls and the crusher 6 times per picture. When the crusher is fast (jaws slamming shut, a
//      sped-up mechanism), a part can travel 30 px or more between two of those moments: more than a ball and the
//      part's own thickness. The part then lands on the far side of the ball.
//   2. In a crowd, the balls push each other. A ball could be shoved more than halfway into a part in one go, and the
//      engine then let it out by the nearest face: the far one.
//   3. (found 2026-12-04) Two parts closing on balls that have no room left (fast jaws, small balls): in one move the gap
//      went from 11 px to 2 px, and the engine shoved the squeezed balls 26 px out through the back of a jaw. The
//      check below looked at where the ball had been against the jaw as it is AFTER the move, and the jaw had just
//      moved onto that spot: the jump went unseen and the ball survived behind the jaw. Where a ball was is now
//      checked against the part as it was when the move began.
//
// What is done here, after every move of the engine:
//   - each move is cut into as many smaller moves as needed, so that a ball and a part never get closer than LIMIT px
//     in one go. Calm moments keep one move, as before;
//   - then every ball is checked against every part, where the part is at the end of the move (which is also where it
//     is drawn). A ball that overlaps a part is slid out. A ball found inside a part, or on the other side of it, is
//     put back where it was, on its own side;
//   - a ball that has no room left (stuck between two parts, or between a part and the ring) bursts, like any crushed
//     ball. A ball just born is protected by the engine for a moment and must not burst: it is taken back and comes out
//     again a little later, where there is room (the jaws were still closing on the spot it was born at).
// Balls locked in the paddles' shut box are left to the engine: being squeezed there is the crush itself.
// The arena can have another shape than a circle: arena.js holds its walls, and they are applied here after every move.
// Checked by _outils/test_collisions.js: run it again after any change here or in the engine.
(function () {
  "use strict";
  const LIMIT = 8, MOST = 48;   // px per move; never more than MOST moves for one engine step
  const ROOM = 0.6;             // a ball whose centre is left closer than ROOM x its radius to a part has no room: it bursts
  const AGAIN = 0.06;           // seconds before a ball born in a closing gap comes out again
  const base = Sim.prototype.physics;
  const N = { x: 0, y: 0 };     // outward direction found by the last distance query

  /* the solid parts of the crusher: where each one is at a time t, and how far a point is from it (negative = inside) */
  function band(sim, k, x, y, pose) {   // one horseshoe: an arc of radius HR and width HW with round ends (same shape as the engine's)
    const cx = pose[0], cy = pose[1], a = pose[2], dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1e-6, half = sim.HW / 2;
    let rel = ((Math.atan2(dy, dx) - a - Math.PI) * SIDE[k]) % TAU; if (rel < 0) rel += TAU;
    if (rel <= SPAN) { const dr = d - sim.HR, sg = dr >= 0 ? 1 : -1; N.x = sg * dx / d; N.y = sg * dy / d; return Math.abs(dr) - half; }
    let best = 1e9;
    for (const e of [0, SPAN]) {
      const ea = a + Math.PI + SIDE[k] * e, qx = x - cx - sim.HR * Math.cos(ea), qy = y - cy - sim.HR * Math.sin(ea), q = Math.hypot(qx, qy) || 1e-6;
      if (q - half < best) { best = q - half; N.x = qx / q; N.y = qy / q; }
    }
    return best;
  }
  function parts(sim) {
    if (sim.slParts) return sim.slParts;
    const out = [], pr = sim.press;
    if (pr) {
      for (let k = 0; k < (pr.n || 2); k++) out.push({
        pose: t => pr.pose(k, t),
        sdf: (x, y, p) => { const d = pr.query(k, x, y, p); N.x = QQ.nx; N.y = QQ.ny; return d; },
        bound: pr.bound ? p => pr.bound(k, p) : null,   // a circle holding the whole part (see far() in the engine)
        after: !pr.afterSolid || pr.afterSolid(k),
      });
    } else {
      for (let k = 0; k < 4; k++) out.push({
        pose: t => { const a = sim.angles(t)[k]; return [CX + sim.OFF * Math.cos(a), CY + sim.OFF * Math.sin(a), a]; },
        sdf: (x, y, p) => band(sim, k, x, y, p), after: false,
      });
      out.push({ pose: () => null, after: false,
        sdf: (x, y) => { const dx = x - CX, dy = y - CY, d = Math.hypot(dx, dy) || 1e-6; N.x = dx / d; N.y = dy / d; return d - sim.HUB; } });
    }
    return (sim.slParts = out);
  }

  /* the farthest any point of the crusher travels between t and t + dt */
  function partMove(sim, t, dt) {
    const pr = sim.press;
    if (!pr) return Math.abs(sim.omega || 0) * dt * (sim.OFF + sim.HR + sim.HW);   // horseshoes: they turn around the centre
    const n = pr.n || 2, reach = 1.2 * R, arm = pr.F || 0;
    let most = 0;
    for (let k = 0; k < n; k++) {
      const a = pr.pose(k, t), b = pr.pose(k, t + dt);
      if (!a || !b || !(a.length >= 3)) continue;
      let turn = Math.abs(b[2] - a[2]) % TAU; if (turn > Math.PI) turn = TAU - turn;
      let d = Math.hypot(b[0] - a[0], b[1] - a[1]) + turn * reach;
      if (a.length > 3) d += Math.abs(b[3] - a[3]) * arm;   // a hinged flap (the paddles)
      if (d > most) most = d;
    }
    return Number.isFinite(most) ? most : 0;
  }

  /* after a move: no ball inside a part, no ball on the wrong side of a part. The move goes from tStart to tEnd */
  function guard(sim, tEnd, tStart) {
    const P = parts(sim), balls = sim.balls, n = balls.length, exploded = sim.explodeT !== null, cyc = sim.boxCyc;
    const shaped = !!window.SLArena && SLArena.shaped(sim);   // an arena that is not round (see arena.js)
    const poses = [];
    let moved = false;
    for (let k = 0; k < P.length; k++) {
      const s = P[k], p1 = poses[k] = s.pose(tEnd);
      if (exploded && !s.after) continue;
      let p0 = null;   // where the part was when the move began (worked out only if needed)
      const startPose = () => p0 || (p0 = tStart === undefined ? p1 : s.pose(tStart));
      for (let i = 0; i < n; i++) {
        const b = balls[i];
        if (cyc >= 0 && b.boxed === cyc) continue;
        const known = b.sx !== undefined;
        // far from the part (farther than its radius plus how far it moved): it can neither touch it nor have jumped over
        // it, so the exact check below would let it go anyway. Same result, much less work in a full ring.
        if (s.bound) { const B = s.bound(p1); if (B && Math.hypot(b.x - B[0], b.y - B[1]) - B[2] > b.r + 1 + (known ? Math.hypot(b.x - b.sx, b.y - b.sy) : 0)) continue; }
        const d1 = s.sdf(b.x, b.y, p1);
        let nx = N.x, ny = N.y, wrong = d1 < 0;
        if (!wrong && known) {   // its centre is outside the part: has it just jumped over it? (the engine lets a ball pushed
                                  // deep into a part out by the nearest face, which can be the far one)
          const mx = b.x - b.sx, my = b.y - b.sy, mv = Math.hypot(mx, my);
          // where it was is checked against the part where the part was then: the part may have moved onto that spot
          // since (jaws closing on balls with no room left: the engine shoved them out through the back of a jaw)
          if (mv > 4 && d1 <= mv + b.r && s.sdf(b.sx, b.sy, startPose()) >= 0) {
            const m = Math.ceil(mv / 2), ts = tStart === undefined ? tEnd : tStart;
            for (let q = 1; q < m && !wrong; q++) if (s.sdf(b.sx + mx * q / m, b.sy + my * q / m, ts === tEnd ? p1 : s.pose(ts + (tEnd - ts) * q / m)) < -1) wrong = true;
          }
        }
        if (!wrong && d1 >= b.r) continue;   // not touching, and on its own side: fine
        if (wrong && known) {   // back to where it was (its own side of the part), just clear of the part as it is now
          const d0 = s.sdf(b.sx, b.sy, p1); nx = N.x; ny = N.y;
          let pen = Math.max(0, b.r - d0);
          if (d0 < 0) {   // the part has moved onto where it was: "its own side" is the side it was on before the move
            s.sdf(b.sx, b.sy, startPose()); nx = N.x; ny = N.y;
            for (let k2 = 0; k2 < 6; k2++) { const d = s.sdf(b.sx + nx * pen, b.sy + ny * pen, p1); if (d >= b.r - 0.01) break; pen += b.r - d; }
          }
          b.x = b.sx + nx * pen; b.y = b.sy + ny * pen;
          const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; }
        } else { const pen = b.r - d1; b.x += nx * pen; b.y += ny * pen; }   // it only overlaps: slide it out
        b.sq = tEnd; moved = true;
      }
    }
    let gone = null;
    for (let i = 0; i < n; i++) {
      const b = balls[i];
      if (b.sq === tEnd) {
        let tight = false;
        if (!exploded) {   // keep it in the arena (after the blast there are no walls any more)
          if (shaped) SLArena.keepIn(sim, b);
          else { const dx = b.x - CX, dy = b.y - CY, d = Math.hypot(dx, dy), lim = sim.reff - b.r; if (d > lim) { b.x = CX + dx / d * lim; b.y = CY + dy / d * lim; } }
        }
        for (let k = 0; k < P.length && !tight; k++) if (!(exploded && !P[k].after) && P[k].sdf(b.x, b.y, poses[k]) < ROOM * b.r) tight = true;   // any room at all?
        if (tight && tEnd >= b.grace) {   // crushed: handed to the engine exactly like one of its own catches
          sim.pinched.push({ x: b.x, y: b.y, t0: sim.t, c: b.c, w: b.w, f: b.f, id: b.id, yg: b.yg, late: b.late, i: 0, j: sim.press ? 1 : 2,
            quick: true, pressure: true, ang: Math.atan2(N.y, N.x) + Math.PI / 2, th: 2 * sim.BR });
          (gone || (gone = new Set())).add(b);
          continue;
        }
        if (tight && sim.press) {   // just born, in a gap that is closing: it goes back in and comes out again in a moment
          sim.birthQ.push({ due: tEnd + AGAIN, x: b.x, y: b.y, ang: Math.atan2(b.vy, b.vx), c: b.c });
          (gone || (gone = new Set())).add(b);
          continue;
        }
        if (tight) { const sp = sim.edgeSpot(); b.x = sp[0]; b.y = sp[1]; }   // horseshoes: their new balls appear along the ring
      }
      b.sx = b.x; b.sy = b.y;
    }
    if (gone) sim.balls = balls.filter(b => !gone.has(b));
    return moved;
  }

  Sim.prototype.physics = function (dt, v) {
    if (api.off) return base.call(this, dt, v);   // for measurements only: the engine alone
    const t0 = this.t, balls = this.balls;
    let fast = 0;
    for (let i = 0; i < balls.length; i++) { const b = balls[i], s = b.vx * b.vx + b.vy * b.vy; if (s > fast) fast = s; }
    // what counts most is how far the crusher travels: a move is repeated in full for every cut, balls against balls
    // included, so it is only cut when needed (the check after each move catches whatever is left)
    const n = Math.max(1, Math.min(MOST, Math.ceil((0.5 * Math.sqrt(fast) * dt + partMove(this, t0, dt)) / LIMIT))), h = dt / n;
    const on = this.explodeT === null || (this.afterOn && this.afterOn());   // after a blast that sends the crusher away, nothing to guard
    // an arena that is not round: the engine's own round wall is pushed far away for the time of its move, and the real
    // walls of the shape are applied right after (arena.js)
    const shaped = !!window.SLArena && SLArena.shaped(this), reff = this.reff;
    for (let i = 0; i < n; i++) {
      this.t = t0 + i * h;
      if (shaped) { this.reff = 1e7; try { base.call(this, h, v); } finally { this.reff = reff; } if (this.explodeT === null) SLArena.walls(this, v); }
      else base.call(this, h, v);
      if (api.beforeGuard) api.beforeGuard(this, t0 + (i + 1) * h);   // for the collision test: the engine's move, before the check
      if (on) guard(this, t0 + (i + 1) * h, t0 + i * h);
      if (api.afterMove) api.afterMove(this, t0 + (i + 1) * h);   // for the collision test: called after every small move
    }
    this.t = t0;   // the engine moves its own clock forward after this
  };

  const api = window.SLCollisions = { LIMIT, partMove, afterMove: null, beforeGuard: null, off: false };
})();
