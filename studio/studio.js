// Public panel of the studio. Loaded after the Atelier engine (classic script, same globals):
// it moves a chosen few of the engine's own controls into an English panel sorted in categories (one shown at a time),
// and adds themes, palettes, the credit counter, the free-plan watermark and the export flow.
// The engine itself is not changed.
(function main() {
  "use strict";
  // test modes exist on this computer only (see "account, credits and plan" below)
  const TEST = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? new URLSearchParams(location.search).get("local") : null;
  if (TEST === "mock" && !window.SLMockSupabase && !main.tried) {   // the pretend account server is loaded first
    main.tried = true; const s = document.createElement("script"); s.src = "/_outils/mock_supabase.js"; s.onload = s.onerror = main; document.head.append(s); return;
  }
  const $ = id => document.getElementById(id);
  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) { if (k === "class") e.className = attrs[k]; else if (k === "text") e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    for (const k of kids) if (k) e.append(k);
    return e;
  };
  function setv(id, v) {
    const e = $(id); if (!e) return;
    if (e.type === "checkbox") e.checked = v; else e.value = v;
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("change", { bubbles: true }));
  }
  const get = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  let track = () => {};   // the steps of a visit, counted without cookies (see "audience and errors" further down)
  function inAppName(ua) {   // the browser built into an app, recognised by its signature ("" for a normal browser)
    return /BytedanceWebview|musical_ly|trill_|TikTok|Bytedance/i.test(ua) ? "TikTok" : /Instagram/.test(ua) ? "Instagram"
      : /FBAN|FBAV|FB_IAB|FBIOS|Messenger/.test(ua) ? "Facebook" : /Snapchat/.test(ua) ? "Snapchat" : /\bLine\//.test(ua) ? "LINE"
      : /Android/.test(ua) && /; wv\)/.test(ua) ? "app" : "";
  }

  /* ------------------------------------------------------------ account, credits and plan
     Online: the account lives in Supabase (sign-in by a 6-digit code sent by email); the plan (free or Pro) is read from it.
     Two test modes, on this computer only (localhost): ?local=1 keeps everything on this device (no account, a switch free / Pro);
     ?local=mock plays the account server with a pretend one (_outils/mock_supabase.js, never published).
     Anywhere else, if the account service could not load (ad blocker, network), the preview works but nothing can be exported. */
  const VKEY = "sl-variant", PKEY = "sl-plan", HKEY = "sl-handle";
  /* LIFETIME ACCESS (since 9 December 2026). Everything can be tried in the preview, for free, with our watermark on it.
     EXPORTING needs lifetime access, paid once (plan "lifetime" in the profile). Pro subscribers from before (plan "pro")
     keep exporting while their subscription runs. FREE_EXPORT = true would bring back the old free plan below: the free
     account would export Horseshoes up to 40 s, etc., with "Pro" marks on the other options (FREE_KINDS and so on). */
  const FREE_EXPORT = false, PRICE = "$9.99", PRICE_LATER = "$19.99";
  // The launch offer ends on 31 December 2026 at midnight, Paris time (the same moment as on the home page). The price
  // must really go up in Stripe on 1 January; after that moment the countdown and the launch lines hide themselves.
  const LAUNCH_END = Date.parse("2026-12-31T23:59:59+01:00");
  const launchLeft = () => {
    const left = LAUNCH_END - Date.now(); if (left <= 0) return "";
    const s = Math.floor(left / 1000), d = Math.floor(s / 86400), two = n => String(n).padStart(2, "0");
    return (d ? d + "d " : "") + two(Math.floor(s % 86400 / 3600)) + "h " + two(Math.floor(s % 3600 / 60)) + "m " + two(s % 60) + "s";
  };
  const FREE_KINDS = ["horseshoes"], FREE_MAX_S = 40, FREE_PALS = 4, FREE_STYLES = ["simple", "legende"];
  /* THE ANIMATED BACKGROUND (the engine's BGFX: 32 quiet moving decors behind the arena, drawn from the colours in use; the
     inside of the arena stays plain). Off by default. Like the rest, everyone can try it; FREE_BG says whether the free
     plan can also export it (false = a Pro option). The choices are kept in this browser (BKEY, read by the engine). */
  const FREE_BG = false, BKEY = "sl-bg";
  const BG_NAMES = { breakout: "Brick breaker", rainglass: "Rain on glass", snowglass: "Snowy window", waterrain: "Rain on water", fairy: "Bokeh lights", ink: "Ink in water", lava: "Plasma", blackhole: "Black hole", storm: "Storm clouds", northern: "Northern lights", embers: "Embers", underwater: "Underwater",
    kaleido: "Kaleidoscope", vortex: "Hypnotic tunnel", holo: "Holographic", lavalamp: "Lava lamp", hextunnel: "Neon tunnel", mandala: "Mandala", stars: "Stars", fireflies: "Fireflies", bokeh: "Bokeh", aurora: "Aurora", grid: "Retro grid", ripples: "Ripples", rays: "Sunburst", rain: "Rain", snow: "Snow",
    bubbles: "Bubbles", waves: "Waves", constellation: "Constellation", shapes: "Shapes", stripes: "Stripes", dots: "Dots", hex: "Honeycomb", spiral: "Galaxy", orbits: "Orbits",
    matrix: "Code rain", skyline: "City", mountains: "Mountains", topo: "Contours", tunnel: "Tunnel", confetti: "Confetti", comets: "Shooting stars", circuit: "Circuit",
    checker: "Checkerboard", spots: "Spotlights", nebula: "Nebula", mosaic: "Mosaic", warp: "Warp speed", bars: "Equalizer" };
  const bgSave = () => put(BKEY, JSON.stringify({ mode: BGFX.mode, kind: BGFX.kind, nonce: BGFX.nonce, level: BGFX.level, cycle: BGFX.cycle, speed: BGFX.speed, rainbow: !!BGFX.rainbow }));
  const bgNext = () => { if (BGFX.mode === "random") { BGFX.nonce = (BGFX.nonce | 0) + 1; bgSave(); } };   // the next video gets another background
  const SB_URL = "https://zzilyxgffljteuqemmyd.supabase.co", SB_KEY = "sb_publishable_Q7YdZwFhuRO6Ul2IQJiOIg_5pmZy8SH";   // public values, safe in the page
  const OFFLINE = TEST === "1", MOCK = TEST === "mock" && !!window.SLMockSupabase;
  const sb = (() => { if (OFFLINE) return null; if (MOCK) return window.SLMockSupabase; try { return window.supabase.createClient(SB_URL, SB_KEY); } catch { return null; } })();
  const NOSB = !OFFLINE && !sb;   // the account service is missing: no sign-in, no export

  /* ------------------------------------------------------------ audience and errors, without cookies
     Each step of a visit is one line in the Supabase table "events" (_outils/supabase_lancement.sql): its name, a short
     detail, the theme, the kind of browser and screen, and a random number that lives only as long as this open page.
     No email, no account, no cookie. Sent with fetch "keepalive" (like sendBeacon, it never holds the page and still
     leaves when the page closes; sendBeacon itself cannot carry the key that Supabase asks for).
     In the test modes (localhost) nothing leaves this computer: the lines go to the console (and to SLMock.events). */
  const VISIT = Math.random().toString(36).slice(2, 12);
  const browserName = () => {
    const u = navigator.userAgent || "", app = inAppName(u);
    const b = /Edg\//.test(u) ? "Edge" : /OPR\//.test(u) ? "Opera" : /Firefox\/|FxiOS/.test(u) ? "Firefox" : /CriOS|Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "Other";
    const os = /Android/.test(u) ? "Android" : /iPhone|iPad|iPod/.test(u) ? "iOS" : /Windows/.test(u) ? "Windows" : /Mac OS X/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : "Other";
    const v = (u.match(/(?:Chrome|CriOS|Version|Firefox|Edg)\/(\d+)/) || [])[1];
    return (app ? app + " app, " : "") + b + (v ? " " + v : "") + " / " + os;
  };
  let tracked = 0;
  track = function (name, detail) {
    if (++tracked > 80) return;   // a page stuck in a loop does not flood the table
    let theme = null; try { theme = cur; } catch {}
    const e = { visit: VISIT, name, detail: detail == null ? null : String(detail).slice(0, 300), theme, page: TEST ? "test" : "studio",
      browser: browserName(), screen: innerWidth + "x" + innerHeight };
    if (TEST) { if (window.SLMock) SLMock.events.push(e); console.debug("[track]", name, detail == null ? "" : detail); return; }
    try { fetch(SB_URL + "/rest/v1/rpc/log_event", { method: "POST", keepalive: true, headers: { apikey: SB_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ e }) }).catch(() => {}); } catch {}
  };
  // errors of the page: a few per visit (the first ones say the most), with the file and the line
  let errors = 0;
  const report = (msg, file, line) => { if (++errors > 5) return; track("error", [String(msg || "?").slice(0, 200), file ? String(file).split("/").pop().split("?")[0] : "", line || ""].filter(Boolean).join(" · ")); };
  addEventListener("error", e => {
    const t = e.target;
    if (t && t !== window && (t.src || t.href)) report("could not load " + String(t.src || t.href).split("/").pop().split("?")[0]);   // a file that did not load
    else if (e.message) report(e.message, e.filename, e.lineno);
  }, true);
  addEventListener("unhandledrejection", e => { const r = e.reason; report("promise: " + (r && (r.message || r.name) || r)); });
  for (const x of window.slEarlyErrors || []) report(x[0], x[1], x[2]);   // errors of the engine, before this file was there
  const NOSB_MSG = "The account service could not load. Check your connection or ad blocker, then reload.";
  let user = null, profile = null, wantExport = false, wantBuy = false;
  const paid = () => OFFLINE ? get(PKEY, "free") === "paid" : !!profile && profile.plan !== "free";
  const signedIn = () => OFFLINE || !!user;
  // The Stripe payment link of lifetime access (one payment). Empty = not on sale: the box sends to the waitlist.
  // See _outils/A_FAIRE_A_LA_MAIN.md, part 15.
  const PAY_LINKS = { lifetime: "https://buy.stripe.com/bJe14naCKegK79M9xfd7q06" };   // $9.99 since 17 December 2026 (the $29.99 link is off)
  // The Stripe customer portal ("https://billing.stripe.com/p/login/..."), where a subscriber changes or cancels their plan.
  // Empty: subscribers are asked to email CONTACT_EMAIL instead. See _outils/A_FAIRE_A_LA_MAIN.md.
  const PORTAL_LINK = "https://billing.stripe.com/p/login/6oU5kD6mu3C679M4cVd7q00";
  const CONTACT_EMAIL = "contact@satisfyinglaboratory.com";   // the address people write to (the same as in terms.html and legal.html)
  // "Continue with Google" in the sign-in box, on top of the email code. Keep false until Google is set up in Supabase
  // (_outils/A_FAIRE_A_LA_MAIN.md, part 13). It never shows in the built-in browser of TikTok, Instagram or Facebook,
  // where Google refuses to sign people in. To try the button on this computer: ?local=mock&google=1
  const GOOGLE_LOGIN = false;
  const GOOGLE_ON = GOOGLE_LOGIN || (TEST === "mock" && /[?&]google=1/.test(location.search));
  const USE_CODE = true;   // true: the email carries a 6-digit code to type (works inside the TikTok browser). false: a sign-in link
  // Cloudflare Turnstile: the "are you a person" check that Supabase requires once its bot protection is on
  // (Authentication > Attack Protection). Put its site key here ON THE SAME DAY. Empty: no check.
  // (?local=mock&captcha=1 uses Cloudflare's test key, which always passes.)
  const TURNSTILE_SITEKEY = TEST === "mock" && /[?&]captcha=1/.test(location.search) ? "1x00000000000000000000AA" : "";
  /* "Report it" under the export button: opens an e-mail to us, already filled with what helps to find the bug (the kind of
     video, its seed, the browser). The person sees it all and sends it, or not. */
  const BUG_EMAIL = CONTACT_EMAIL || "contact@satisfyinglaboratory.com";
  // the link is under the export button, and in the plans box (on phones, where the export area keeps only the essentials)
  for (const a of document.querySelectorAll("[data-bug]")) a.addEventListener("click", () => {
    let info = ""; try { info = "Video: " + cur + ", seed " + getParams().seed + "\nBackground: " + (BGFX.mode === "none" ? "none" : BGFX.shown || BGFX.kind) + "\nBrowser: " + navigator.userAgent; } catch {}
    a.href = "mailto:" + BUG_EMAIL + "?subject=" + encodeURIComponent("Bug report") + "&body=" + encodeURIComponent("What I did:\n\nWhat I saw:\n\n\n(Added by the Studio, to help us find it)\n" + info);
    track("bug_link");
  });
  const contactHtml = () => CONTACT_EMAIL ? `<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>` : `us (see the <a href="../legal.html" target="_blank" rel="noopener">legal notice</a>)`;
  let locksShown = null, thanking = false;
  function paint() {
    const pro = paid();
    $("slCreditsN").textContent = "";
    $("slCreditsL").textContent = !signedIn() ? "Sign in" : !pro ? "Free" : profile && profile.plan === "pro" ? "Pro" : "Lifetime";
    $("slCredits").classList.toggle("pro", signedIn() && pro);
    $("slPlanToggle").textContent = pro ? "Back to free (offline test only)" : "Preview with lifetime access (offline test only)";
    if (booted && locksShown !== null && locksShown !== !pro) build();   // the "Pro" marks of the panel follow the plan
    if (booted) planHint();
    if (typeof renderer !== "undefined" && !playing) renderer.draw(sim);
  }
  async function refresh() {
    if (!sb) { paint(); return; }
    try {
      const { data } = await sb.auth.getSession(); user = data.session ? data.session.user : null;
      if (user) {
        const r = await sb.from("profiles").select("plan").eq("id", user.id).maybeSingle();
        profile = r.data || (r.error && profile) || { plan: "free" };   // no answer: keep what was known
      } else profile = null;
    } catch { user = null; profile = null; }
    paint();
    if (user && auth.open) {   // signed in (here, or from the link opened in another tab): carry on
      auth.close();
      if (wantExport) { wantExport = false; $("slExport").click(); }
      else if (wantBuy) { wantBuy = false; if (paid()) openPlans(); else $("slBuy_lifetime").click(); }
    }
  }
  if (sb) sb.auth.onAuthStateChange(() => { setTimeout(refresh, 0); });

  const plans = $("slPlans"), auth = $("slAuth");
  const planOf = () => paid() ? "pro" : "free";
  // a subscriber is never sent to a payment link again (that would start a second subscription): the Stripe portal instead
  const subscribed = () => !OFFLINE && !!user && !!profile && profile.plan === "pro";
  const plansOpen = () => !OFFLINE && !!PAY_LINKS.lifetime;
  function openPlans(uses) {   // uses: true when the person tried to export (or, with FREE_EXPORT, the Pro options that video uses)
    const wall = !!uses && (uses === true || uses.length > 0), open = plansOpen(), sub = subscribed(), pro = paid();
    $("slPlansTitle").textContent = pro ? (sub ? "You are on Pro" : "You have lifetime access") : wall ? "Export your video" : "Lifetime access";
    $("slPlansLead").textContent = pro ? "Every theme and every crusher, videos up to 70 s, your own song, no watermark, and every new theme."
      : wall ? "You can try everything here for free. To export, get lifetime access: pay once, export as many videos as you like."
      : "Try everything here for free. Pay once to export as many videos as you like, forever.";
    const ul = $("slUses"); ul.textContent = ""; ul.hidden = !(wall && uses !== true);
    if (wall && uses !== true) for (const u of uses) ul.append(el("li", { text: u }));
    $("slMakeFree").hidden = !(FREE_EXPORT && wall); $("slSignInPro").hidden = signedIn();
    $("slPlanToggle").hidden = !OFFLINE;
    $("slAccount").hidden = !user; if (user) $("slAccountMail").textContent = user.email;
    for (const p of plans.querySelectorAll(".plan")) p.classList.toggle("mine", signedIn() && p.dataset.plan === planOf());
    { const b = $("slBuy_lifetime"); b.hidden = !open || pro; b.disabled = false; $("slConsentBox").hidden = b.hidden; $("slConsentErr").hidden = true; }
    $("slManage").hidden = !sub || !PORTAL_LINK;
    $("slManageMail").hidden = !sub || !!PORTAL_LINK;
    if (sub && !PORTAL_LINK) $("slManageMail").innerHTML = "To change or cancel your plan, write to " + contactHtml() + " from the email of your account.";
    $("slWait").hidden = open || pro;
    track("plans_box", wall ? "wall" + (uses === true ? "" : ": " + uses.join(" + ")) : sub ? "subscriber" : pro ? "lifetime" : "plans");
    history();
    $("slProof").hidden = $("slProofNote").hidden = pro;
    launchTick(); clearInterval(launchTimer); if (!pro) launchTimer = setInterval(() => { if (!plans.open) clearInterval(launchTimer); else launchTick(); }, 1000);
    $("slPlansNote").textContent = pro ? "" : open ? "One payment, no subscription. Tax included." : "Lifetime access opens soon.";
    plans.showModal();
  }
  let launchTimer = 0;
  function launchTick() {   // the countdown of the offers box; after the end, the launch lines go
    const t = launchLeft(); $("slCdBox").hidden = !t; if (t) $("slCd").textContent = t;
    const l = plans.querySelector(".later"); if (l) l.hidden = !t;
  }
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  async function history() {   // the account box: the last exports (table "exports"), and how to delete the account
    const on = !!user && !!sb, list = $("slHistory");
    $("slHistoryBox").hidden = $("slDeleteBox").hidden = !on;
    if (!on) return;
    $("slDeleteText").innerHTML = (subscribed() ? "First cancel your subscription (the button above), so that you are not charged again. " : "")
      + "Then write to " + contactHtml() + " from " + esc(user.email) + ", with “Delete my account” as the subject. We delete your account and its history within 30 days and confirm it by email. The videos you downloaded stay yours.";
    list.textContent = ""; list.append(el("li", { class: "wait", text: "Loading…" }));
    let rows = null;
    try { const r = await sb.from("exports").select("theme,cost,created_at").order("created_at", { ascending: false }).limit(20); rows = r.error ? null : r.data; } catch {}
    list.textContent = "";
    if (!rows) { list.append(el("li", { text: "Your history could not be loaded. Check your connection." })); return; }
    if (!rows.length) { list.append(el("li", { text: "No export yet." })); return; }
    for (const x of rows) {
      const when = new Date(x.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      list.append(el("li", null, el("b", { text: (VARIANTS[x.theme] || { name: x.theme || "Video" }).name }), el("span", { text: when })));
    }
  }
  $("slCredits").addEventListener("click", () => {
    if (NOSB) { setErr(NOSB_MSG); $("slErr").scrollIntoView({ block: "nearest" }); return; }
    if (signedIn()) openPlans(); else openAuth(false);
  });
  // the launch offer in the header: free accounts only, until the offer ends; it opens the buy box
  $("slOffer").addEventListener("click", () => { track("offer_pill"); if (NOSB) return; openPlans(); });
  function offerTick() {
    const t = !paid() && launchLeft(); $("slOffer").hidden = !t;
    if (t) $("slOfferCd").textContent = t.replace(/ \d+m \d+s$/, "") + " left";   // days and hours: it fits on a phone
  }
  offerTick(); setInterval(offerTick, 1000);
  $("slMakeFree").addEventListener("click", () => { plans.close(); makeFree(); });
  $("slSignInProB").addEventListener("click", () => { plans.close(); openAuth(true); });
  $("slPlanToggle").addEventListener("click", () => { put(PKEY, paid() ? "free" : "paid"); paint(); plans.close(); });
  $("slBuy_lifetime").addEventListener("click", () => {
    // EU law: access to digital content starts at once only with the buyer's express request, and their acknowledgement
    // that the right of withdrawal ends with it (here: at the first export). Asked here, before the payment page.
    if (!$("slConsent").checked) { $("slConsentErr").hidden = false; $("slConsent").focus(); return; }
    if (!user) { plans.close(); wantBuy = true; openAuth(false); return; }   // the purchase belongs to an account: sign in first
    if (paid()) { openPlans(); return; }   // bought meanwhile (in another tab)
    track("plan_click", "lifetime");
    // the account id travels with the payment, so that the server knows which account gets lifetime access
    location.href = PAY_LINKS.lifetime + "?client_reference_id=" + encodeURIComponent(user.id) + "&prefilled_email=" + encodeURIComponent(user.email);
  });
  $("slManage").addEventListener("click", () => {   // the Stripe customer portal: change plan, cancel, invoices, card
    track("plan_click", "manage");
    if (PORTAL_LINK) location.href = PORTAL_LINK + (user && user.email ? "?prefilled_email=" + encodeURIComponent(user.email) : "");
  });
  $("slSignOut").addEventListener("click", async () => { plans.close(); try { await sb.auth.signOut(); } catch {} });
  // A tap on the dark area around a box closes it, but only when the press STARTED there too: selecting text in the box
  // (or in the email field) and letting go outside of it must not close the box. Outside = beyond the box's own edges.
  const outside = (d, e) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  for (const d of [plans, auth, $("slResult")]) {
    let downOut = false;
    d.addEventListener("pointerdown", e => { downOut = e.target === d && outside(d, e); });
    d.addEventListener("click", e => { if (downOut && e.target === d && outside(d, e)) d.close(); downOut = false; });
  }
  $("slResult").addEventListener("close", () => $("slVideo").pause());

  /* sign in: the email, then the code received by email (the person never leaves the page, which matters inside the TikTok browser) */
  let authMail = "";
  function authStep(n, err) {
    $("slAuthStep1").hidden = n !== 1; $("slAuthStep2").hidden = n !== 2;
    $("slCodeBox").hidden = !USE_CODE; $("slLinkBox").hidden = USE_CODE;
    $("slAuthErr").hidden = !err; $("slAuthErr").textContent = err || "";
  }
  // the bot check (only when TURNSTILE_SITEKEY is set): loaded when the sign-in box first opens; each token is used once
  let captcha = null;
  const CAPTCHA_FAIL = "The security check could not load. Check your connection or ad blocker, then reload.";
  function loadCaptcha() {
    if (!TURNSTILE_SITEKEY || captcha) return;
    captcha = { id: null, token: "", failed: false };
    window.slCaptchaReady = () => {
      try {
        captcha.id = window.turnstile.render("#slCaptcha", { sitekey: TURNSTILE_SITEKEY, theme: "dark", size: "flexible",
          callback: t => { captcha.token = t; }, "expired-callback": () => { captcha.token = ""; }, "error-callback": () => { captcha.token = ""; } });
      } catch { captcha.failed = true; }
    };
    const s = document.createElement("script"); s.async = true;
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=slCaptchaReady";
    s.onerror = () => { captcha.failed = true; authStep(1, CAPTCHA_FAIL); };
    document.head.append(s);
  }
  function captchaToken() {   // the token to send, then a new check for the next request
    if (!TURNSTILE_SITEKEY) return undefined;
    const t = captcha && captcha.token; if (!t) return null;
    captcha.token = ""; try { window.turnstile.reset(captcha.id); } catch {}
    return t;
  }
  function openAuth(forExport) {
    wantExport = forExport; loadCaptcha(); track("signin_box", forExport ? "export" : "credits");
    $("slAuthTitle").textContent = forExport ? "Sign in to export" : "Sign in";
    $("slSend").textContent = USE_CODE ? "Email me a code" : "Email me a sign-in link";
    $("slGoogleBox").hidden = !(GOOGLE_ON && !INAPP && !ownFiles());
    authStep(1); auth.showModal(); $("slEmail").focus();
  }
  // Google sends the person to its own page and back: a song or a sound added from the device would be lost on the way.
  // With one of those in the video, only the email code is offered (it never leaves the page).
  const ownFiles = () => /^Song: /.test(songName) || [...document.querySelectorAll("input[type=file]")].some(f => f.files && f.files.length);
  async function googleSignIn() {
    const b = $("slGoogle"); b.disabled = true; track("signin_google");
    let error = null;
    try { ({ error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } })); }
    catch (e) { error = e || new Error("network"); }
    b.disabled = false;
    if (error) { authStep(1, "Google sign-in could not start. Use the email code below instead."); track("signin_error", "google: " + (error.message || "no answer")); }
  }
  $("slGoogle").addEventListener("click", googleSignIn);
  const authMsg = e => { const m = (e && e.message) || ""; return /rate|seconds|too many/i.test(m) ? "Too many tries. Wait a minute, then try again." : /expired|invalid/i.test(m) ? "That code is wrong or has expired. Check it, or ask for a new one." : "Something went wrong. Check your connection and try again."; };
  let sentAt = 0;
  async function sendCode(again) {
    const mail = again === true ? authMail : $("slEmail").value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) { authStep(1, "Please enter a valid email."); return; }
    const token = captchaToken();
    if (token === null) { authStep(again === true ? 2 : 1, captcha && captcha.failed ? CAPTCHA_FAIL : "One moment: the security check is not finished. Try again in a few seconds."); return; }
    const btn = again === true ? $("slResend") : $("slSend"), was = btn.textContent;
    btn.disabled = true; btn.textContent = "Sending…";
    let error = null;
    try { ({ error } = await sb.auth.signInWithOtp({ email: mail, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname, captchaToken: token } })); }
    catch (e) { error = e || new Error("network"); }
    btn.disabled = false; btn.textContent = was;
    if (error) { authStep(again === true ? 2 : 1, authMsg(error)); track("signin_error", "send: " + (error.message || "no answer")); return; }
    sentAt = Date.now(); authMail = mail; $("slEmailShown").textContent = $("slEmailShown2").textContent = mail;
    if (again !== true) $("slCode").value = "";
    authStep(2); $("slResent").hidden = again !== true; if (USE_CODE) $("slCode").focus();
  }
  async function checkCode() {
    const code = $("slCode").value.replace(/\D/g, "");
    if (code.length < 6) { authStep(2, "Enter the code from the email."); return; }
    $("slVerify").disabled = true; $("slVerify").textContent = "Checking…";
    let error = null;
    try { ({ error } = await sb.auth.verifyOtp({ email: authMail, token: code, type: "email" })); } catch (e) { error = e || new Error("network"); }
    $("slVerify").disabled = false; $("slVerify").textContent = "Sign in";
    if (error) { authStep(2, authMsg(error)); track("signin_error", "code: " + (error.message || "no answer")); return; }
    track("signin_ok");
    await refresh();
  }
  $("slSend").addEventListener("click", sendCode);
  $("slResend").addEventListener("click", () => {   // the service accepts one email a minute
    const wait = Math.ceil((sentAt + 60000 - Date.now()) / 1000);
    if (wait > 0) { authStep(2, "You can ask for a new code in " + wait + " s."); return; }
    sendCode(true);
  });
  $("slEmail").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); sendCode(); } });
  $("slVerify").addEventListener("click", checkCode);
  $("slCode").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); checkCode(); } });
  $("slBack").addEventListener("click", () => authStep(1));

  /* ------------------------------------------------------------ under the ring (preview and export): our watermark on the
     free plan, or the person's own @name instead (a Pro option, typed in the Text step). Pro without a name: nothing. */
  let handleText = get(HKEY, "").trim().slice(0, 30);
  // the promo line (asked 2026-12-09): a small « Made with satisfyinglaboratory.com · Try it for free · Link in bio » under
  // the ring, on or off (Text step), kept in this browser. Free for everyone: it advertises the site on every video.
  let promoOn = get("sl-promo", "") === "1";
  const drawBefore = Renderer.prototype.draw;
  Renderer.prototype.draw = function (s) {
    const r = drawBefore.call(this, s);
    // without lifetime access the preview always carries our watermark (a screen recording of it stays marked)
    if (!this.isInner) {
      let b = true;
      if (!paid() && !FREE_EXPORT) badge(this.ctx, s.P, "SATISFYING LABORATORY", true); else if (handleText) badge(this.ctx, s.P, handleText, false); else if (!paid()) badge(this.ctx, s.P, "SATISFYING LABORATORY", true); else b = false;
      if (promoOn) promo(this.ctx, s.P, b);
    }
    return r;
  };
  const underY = P => P.slBite ? ((P.textBot || "").trim() ? 1752 : 1500) : (P.textBot || "").trim() ? 1668 : 1436;   // Bite Force: under its force meter
  function promo(g, P, under) {   // two small lines, under the badge if there is one
    const y0 = underY(P) + (under ? 66 : 0);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = "rgba(0,0,0,0.85)"; g.shadowBlur = 8; g.fillStyle = "#fff"; g.globalAlpha = 0.95;
    g.font = '800 30px "Montserrat", "Arial Black", sans-serif'; g.fillText("Made with satisfyinglaboratory.com", W / 2, y0);
    g.globalAlpha = 0.85; g.font = '700 25px "Montserrat", "Arial", sans-serif'; g.fillText("Try it for free · Link in bio", W / 2, y0 + 38);
    g.restore();
  }
  function badge(g, P, label, logo) {
    const y = underY(P);   // right under the ring, or under the bottom text
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "source-over"; g.shadowBlur = 0;
    g.font = '800 30px "Montserrat", "Arial Black", sans-serif'; g.textAlign = "left"; g.textBaseline = "middle";
    const tw = g.measureText(label).width, w = tw + (logo ? 92 : 60), h = 58, x = (W - w) / 2;
    g.globalAlpha = 0.6; g.fillStyle = "#000"; g.beginPath(); g.roundRect(x, y - h / 2, w, h, h / 2); g.fill();
    g.globalAlpha = 0.92;
    if (logo) {
      g.strokeStyle = "#fff"; g.lineWidth = 3.5; g.beginPath(); g.arc(x + 34, y, 13, 0, TAU); g.stroke();
      g.fillStyle = "#ffd23f"; g.beginPath(); g.arc(x + 39, y - 3, 4.5, 0, TAU); g.fill();
    }
    g.fillStyle = "#fff"; g.fillText(label, x + (logo ? 62 : 30), y + 1);
    g.restore();
  }

  /* ------------------------------------------------------------ themes, their versions and their settings
     The settings are sorted in categories (the menu). One category is shown at a time: a few main settings first,
     and the ones marked A() under "More settings". */
  const PAL_NAMES = ["Midnight Neon", "Lagoon", "Ember", "Candy Pink", "Gold & Night", "Chrome", "Matrix", "Ruby", "Aurora", "Deep Ocean", "Waves",
    "Sunset", "Mint", "Lava", "Royal", "Toxic", "Bubble gum", "Snow", "Cherry", "Galaxy", "Rainbow"];
  // ten more palettes, added to the engine's own list (its buttons are drawn again with them)
  PRESETS.push(
    { name: "Sunset", bg: "#1a0a12", ring: "#ff7a59", steel: "orrose", pal: "fire", spoke: "#ffcf5c" },
    { name: "Mint", bg: "#04140f", ring: "#3dffc0", steel: "chrome", pal: "aurora", spoke: "#c6ff6b" },
    { name: "Lava", bg: "#140302", ring: "#ff3b1f", steel: "graphite", pal: "fire", spoke: "#ff9a3c" },
    { name: "Royal", bg: "#0b0718", ring: "#ffd23f", steel: "or", pal: "neon", spoke: "#9a6bff" },
    { name: "Toxic", bg: "#070f02", ring: "#b6ff2e", steel: "graphite", pal: "matrix", spoke: "#39ff7a" },
    { name: "Bubblegum", bg: "#1a0a1c", ring: "#7ae0ff", steel: "ivoire", pal: "candy", spoke: "#ff7ad9" },
    { name: "Snow", bg: "#0b0e14", ring: "#ffffff", steel: "chrome", pal: "ice", spoke: "#a9c7ff" },
    { name: "Cherry", bg: "#170207", ring: "#ff2d55", steel: "acier", pal: "ruby", spoke: "#ffd0dc" },
    { name: "Galaxy", bg: "#07051a", ring: "#b04dff", steel: "bleuacier", pal: "abyss", spoke: "#ff5fd2" },
    { name: "Rainbow", bg: "#08080e", ring: "#ffffff", steel: "chrome", pal: "rainbow", spoke: "#ffd23f" },
    // colour mixes (2026-12-09): two or three families that do not usually go together, for videos that stand out
    { name: "Vaporwave", bg: "#12061f", ring: "#ff71ce", steel: "chrome", pal: "vapor", spoke: "#01cdfe" },
    { name: "Synthwave", bg: "#13001f", ring: "#ff9e00", steel: "graphite", pal: "synth", spoke: "#d300c5" },
    { name: "Peach & Teal", bg: "#06171a", ring: "#ffb38a", steel: "orrose", pal: "peach", spoke: "#2ec4b6" },
    { name: "Lemon & Grape", bg: "#0f0618", ring: "#f7ff3c", steel: "graphite", pal: "lemongrape", spoke: "#9b5de5" },
    { name: "Seventies", bg: "#1a0f05", ring: "#f4a261", steel: "cuivre", pal: "seventies", spoke: "#8a9a3a" },
    { name: "Cotton Candy", bg: "#160d1f", ring: "#a0e7ff", steel: "ivoire", pal: "cotton", spoke: "#ffb6e1" },
    { name: "Watermelon", bg: "#07140a", ring: "#ff4f6d", steel: "acier", pal: "melon", spoke: "#7bd36b" },
    { name: "Mint Choc", bg: "#120a06", ring: "#98ffd9", steel: "cuivre", pal: "mintchoc", spoke: "#b07a52" },
    { name: "UV & Lime", bg: "#050012", ring: "#c6ff00", steel: "graphite", pal: "uvlime", spoke: "#7a00ff" },
    { name: "Koi", bg: "#02121c", ring: "#ff8c42", steel: "or", pal: "koi", spoke: "#ffffff" },
    { name: "Holographic", bg: "#0d0d16", ring: "#e0e0ff", steel: "chrome", pal: "holo", spoke: "#ffb3e6" },
    { name: "Blood Orange", bg: "#040a1f", ring: "#ff5e1a", steel: "bleuacier", pal: "navyorange", spoke: "#4fa3ff" },
    // more « one colour per hit » ambiances, like Waves (2026-12-09): every crush sends out balls of one colour, and the
    // next crush a colour far from it, so the ring fills in bold bands
    { name: "Neon Waves", bg: "#05030c", ring: "#ffffff", steel: "chrome", pal: "wavesNeon", spoke: "#00e5ff" },
    { name: "Vapor Waves", bg: "#12061f", ring: "#01cdfe", steel: "chrome", pal: "wavesVapor", spoke: "#ff71ce" },
    { name: "Fire & Ice Waves", bg: "#06070f", ring: "#7af0ff", steel: "acier", pal: "wavesFireIce", spoke: "#ff3b1f" },
    { name: "Candy Waves", bg: "#140a18", ring: "#ffe15f", steel: "ivoire", pal: "wavesCandy", spoke: "#ff5fa2" },
    { name: "Opposite Waves", bg: "#0a0a0a", ring: "#ffffff", steel: "graphite", pal: "wavesComplement", spoke: "#ff7a00" },
    { name: "Retro Waves", bg: "#140c06", ring: "#e9c46a", steel: "cuivre", pal: "wavesRetro", spoke: "#2a9d8f" },
    { name: "Synth Waves", bg: "#13001f", ring: "#ff2a6d", steel: "graphite", pal: "wavesSynth", spoke: "#05d9e8" },
    { name: "Pastel Waves", bg: "#15101d", ring: "#ffffff", steel: "ivoire", pal: "wavesCotton", spoke: "#a0e7ff" },
    { name: "UV Waves", bg: "#050012", ring: "#c6ff00", steel: "graphite", pal: "wavesUV", spoke: "#e100ff" });
  renderPresets();
  const LY_NAMES = ["Pink, violet, blue", "Fire", "Ocean", "Neon green", "Gold", "Ice", "Candy", "Blood & night", "Rainbow", "Black & white"];
  const BALL_PALS = [["rainbow", "Rainbow"], ["neon", "Neon"], ["fire", "Fire"], ["ocean", "Ocean"], ["candy", "Candy"], ["gold", "Gold"], ["ice", "Ice"], ["matrix", "Matrix"], ["ruby", "Ruby"],
    ["aurora", "Aurora"], ["abyss", "Deep ocean"],
    ["vapor", "Mix: vaporwave"], ["synth", "Mix: synthwave"], ["peach", "Mix: peach & teal"], ["lemongrape", "Mix: lemon & grape"], ["seventies", "Mix: seventies"],
    ["cotton", "Mix: cotton candy"], ["melon", "Mix: watermelon"], ["mintchoc", "Mix: mint choc"], ["uvlime", "Mix: UV & lime"], ["koi", "Mix: koi"],
    ["holo", "Mix: holographic"], ["navyorange", "Mix: blood orange & navy"], ["mono", "One single colour"], ["waves", "Waves: one colour per hit"], ["wavesRainbow", "Rainbow waves"],
    ["wavesNeon", "Neon waves"], ["wavesVapor", "Vapor waves"], ["wavesFireIce", "Fire & ice waves"], ["wavesCandy", "Candy waves"], ["wavesComplement", "Opposite waves"],
    ["wavesRetro", "Retro waves"], ["wavesSynth", "Synth waves"], ["wavesCotton", "Pastel waves"], ["wavesUV", "UV waves"]];
  // settings shared by the crusher versions: the ones behind the videos that got views, with fewer balls (ballR 12 and
  // satMax 1.3 instead of 9.5 and 1.6: about 1,400 balls at the end instead of 2,800), so that slower devices keep up
  // seed 7: with these settings the first ball pops on time with the three crushers (videos of 20 to 22 s)
  const CRUSH = { seed: 7, gameMode: "classic", look: "balls", shoeLook: "metal", startBalls: 1, perPop: 5, ballR: 12, speed: 780, firstMin: 12, firstOn: true, firstColor: "#ffffff",
    endMode: "pressure", satMax: 1.3, satDur: 1, maxDur: 30 /* the length of a « Stay full » video (the other endings do not use it, see arena.js) */, spd0: 1.4, spd1: 3, spdRamp: 20, spdCurve: "late", popVol: 0.8, explVol: 0.9 };
  const R = (id, label) => ({ t: "range", id, label }), C = (id, label) => ({ t: "check", id, label }), K = (id, label) => ({ t: "color", id, label }),
    S = (id, label, options) => ({ t: "select", id, label, options }), A = it => ({ ...it, adv: true });
  const cat = (k, name, hint, items) => ({ k, name, hint, items });
  const ICONS = {
    theme: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
    crusher: '<rect x="4" y="3" width="16" height="4.5" rx="1.5"/><rect x="4" y="16.5" width="16" height="4.5" rx="1.5"/><circle cx="12" cy="12" r="2.4"/>',
    arena: '<circle cx="12" cy="12" r="9"/><circle cx="15.2" cy="9.2" r="2.1"/>',
    colours: '<path d="M12 3c3.6 4.3 6 7.3 6 10.5a6 6 0 0 1-12 0C6 10.3 8.4 7.3 12 3z"/>',
    balls: '<circle cx="8" cy="15" r="4.5"/><circle cx="16.5" cy="8" r="3.2"/><circle cx="18" cy="17.5" r="1.9"/>',
    text: '<path d="M5 7V4.5h14V7"/><path d="M12 4.5v15"/><path d="M9 19.5h6"/>',
    sound: '<path d="M4 10v4h3.5L12 18V6L7.5 10z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a7.8 7.8 0 0 1 0 11"/>',
    song: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    layers: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.6"/><circle cx="12" cy="12" r="2"/>',
    ball: '<circle cx="12" cy="12" r="4.6"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
    timing: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4.5l3 1.8M9.5 2.5h5"/>',
    background: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 15.5c3-3 5 1.5 8-1s5 .5 10-3"/><circle cx="8.5" cy="8.5" r="1.2"/><circle cx="15.5" cy="7.5" r="1.2"/>',
  };
  const THEME = cat("theme", "Theme", "Pick the kind of video you want to make.", [{ t: "themes" }]);
  const PALETTES = { t: "palettes" };
  const TEXT = cat("text", "Text", "A hook above the ring, a call to comment below it.", [
    { t: "text", id: "textTop", label: "Text above the ring", ph: "e.g. How long will the white ball survive?" },
    { t: "text", id: "textBot", label: "Text below the ring", ph: "e.g. Comment the second it pops" },
    { t: "ideas" }, { t: "styles" }, { t: "handle" }, { t: "promo" }, A(C("textUpper", "ALL CAPS")),
    A(S("textColors", "Text colours", [["split", "Top: ring colour · Bottom: accent"], ["ring", "Both: ring colour"], ["accent", "Both: accent colour"]])),
    A(R("textSizeTop", "Top text: size")), A(R("textPosTop", "Top text: height in the video")), A(R("textSizeBot", "Bottom text: size")), A(R("textPosBot", "Bottom text: height in the video"))]);
  const crusher = (...items) => cat("crusher", "Crusher", "What crushes the balls and its colours. Its speed is set in the last step, Timing.", [{ t: "mechs" }, PALETTES, ...items]);
  const CRUSH_ARENA = cat("arena", "Arena", "Its look, its size, its colours, and how the video ends.", [{ t: "lines" }, R("slSize", "Arena size"),
    K("ringColor", "Line colour"), K("rGlow", "Second colour (two colours, candies)"), K("bgColor", "Background colour"),
    { t: "choice", id: "endMode", label: "When the ring is full", options: [["pressure", "Overload", "It keeps filling under pressure, then cuts"], ["explode", "Burst", "The ring explodes in slow motion"], ["steady", "Stay full", "Every popped ball is replaced"]] },
    A(R("satMax", "Overload: how much fuller it gets")), A(R("satDur", "Overload: how long before the cut")), A(R("slow", "Burst: slow-motion speed")), A(R("slowLen", "Burst: slow-motion length"))]);
  const BALLS = cat("balls", "Balls", "What they look like, how many, how big, how fast.", [{ t: "balltypes" }, R("perPop", "New balls per pop"), R("ballR", "Ball size"), A(R("speed", "Ball speed")), A(R("startBalls", "Balls at the start")),
    A({ t: "colorcheck", check: "firstOn", color: "firstColor", label: "Hero ball: its own colour" }), A(S("palette", "Ball colours", BALL_PALS)), A(K("monoColor", "The colour, when balls have one single colour"))]);
  const crushSound = (...items) => cat("sound", "Sound", "The sound of each pop and of the burst, and their volumes.", [{ t: "sound", kind: "pop" }, { t: "sound", kind: "burst" }, R("popVol", "Pop volume"), R("explVol", "Burst volume"), ...items,
    A({ t: "file", id: "popFile", label: "Your own pop sound" }), A({ t: "file", id: "explFile", label: "Your own burst sound", reset: "explReset" })]);
  // the last step: how long the video lasts, how fast the crusher goes, and when the first ball pops (see « Timing » below)
  const TIMING = cat("timing", "Timing", "Last step: how long the video lasts, how fast the crusher goes, and when the first ball pops. The Studio works out the rest.", [{ t: "timing" }]);
  const BACKGROUND = cat("background", "Background", "A quiet moving decor behind the arena, so that no two of your videos look the same. The inside of the arena stays plain: the balls stay the subject.", [{ t: "bgfx" }]);
  const crushCats = (mechItems, soundItems) => [THEME, crusher(...mechItems), CRUSH_ARENA, BACKGROUND, BALLS, TEXT, crushSound(...soundItems), TIMING];
  const VARIANTS = {
    paddles: { name: "Paddles", tool: "crush", preset: 7, defaults: { ...CRUSH, mech: "scoop", sRate: 15, sSize: 1, sOrbit: 8, sThud: 0.5 },
      cats: crushCats([R("sSize", "Paddle length"), R("sOrbit", "Spin speed"), A(R("sRate", "Grabs per minute"))], [R("sThud", "Paddle snap volume")]) },
    horseshoes: { name: "Horseshoes", tool: "crush", preset: 0, defaults: { ...CRUSH, firstMin: 16, mech: "fers", shoeScale: 1, thick: 1, rot: 57.5, pack: 0.75 },
      cats: crushCats([R("shoeScale", "Ring size"), R("thick", "Thickness"), A(R("rot", "Spin speed"))], []) },
    jaws: { name: "Jaws", tool: "crush", preset: 3, defaults: { ...CRUSH, firstColor: "#00e5ff", mech: "jaws", jSpeed: 420, jSize: 1, jOrbit: 8, jVol: 0.6 },
      cats: crushCats([R("jSize", "Jaw size"), R("jSpeed", "Jaw speed"), A(R("jOrbit", "Spin speed"))], [R("jVol", "Jaw snap volume")]) },
    // the Atelier's 9th crusher (its « essuie-glace dentelé »): a bowl with a hub at the bottom of the ring, and a blade that
    // sweeps from one wall to the other, rests a moment against it, then sweeps back. It can only crush when the blade hits a
    // wall (every 1.55 s: at 0.77, 2.32 … 10.04, 11.6, 13.15 s): first pop at 11.5 s and seed 2 put the white ball's pop at
    // 11.6 s and the end at 18.6 s (with seed 7 and 12 s, as for the others, the plan misses and it pops at 8.5 s)
    wiper: { name: "Wiper", tool: "crush", preset: 1, defaults: { ...CRUSH, seed: 2, firstMin: 11.5, mech: "wiper", wPeriod: 3.1, wWall: 50, wLen: 0.92, wWide: 0.17, wColors: "pair", wVol: 0.5 },
      cats: crushCats([R("wPeriod", "Time for one sweep there and back"), R("wLen", "Blade length"), A(R("wWall", "Bowl opening")), A(R("wWide", "Blade tip width")),
        A(S("wColors", "New balls", [["pair", "Same colour for all the balls of one crush"], ["random", "Random colour"], ["parent", "Colour of the crushed ball"]]))], [R("wVol", "Blade volume")]) },
    // the Atelier's « crochets » (2026-12-09): two hooks on a gear in the middle, turning in opposite directions like
    // scissors. They close into one ring, then cross: whatever is caught between them is crushed against the gear
    hooks: { name: "Hooks", tool: "crush", preset: 10, defaults: { ...CRUSH, mech: "hooks", perPop: 4, hSpeed: 55, hSize: 0.3, hSpan: 185, hThick: 1, hDrift: 9, hColors: "pair" },
      cats: crushCats([R("hSize", "Hook size"), R("hSpeed", "Hook speed"), A(R("hSpan", "Hook length")), A(R("hThick", "Thickness")), A(R("hDrift", "Slow turn of the pair")),
        A(S("hColors", "New balls", [["pair", "Same colour for all the balls of one crush"], ["parent", "Colour of the crushed ball"], ["random", "Random colour"]]))], []) },
    // the Atelier's « bras rotatif »: fixed spokes from the centre, and a metal arm turning around it that pins the balls against them
    arms: { name: "Spinning arm", tool: "crush", preset: 9, defaults: { ...CRUSH, mech: "rotor", rSpeed: 110, rSpokes: 5, rSpokeLen: 0.78, rArms: 1, rDir: 1, rColors: "pair" },
      cats: crushCats([R("rSpokes", "Number of spokes"), R("rSpokeLen", "Spoke length"), A(R("rSpeed", "Arm speed")),
        A(S("rArms", "Arms", [["1", "One arm"], ["2", "Two opposite arms"]])), A(S("rDir", "Direction", [["1", "Clockwise"], ["-1", "Anticlockwise"]])),
        A(S("rColors", "New balls", [["pair", "Same colour for both balls of one crush"], ["parent", "Colour of the crushed ball"], ["random", "Random colour"]]))], []) },
    // Music: the look and the rhythm of its reference video (music.js): the ball is trapped in the disc (the music is
    // quiet) or escapes and breaks layers (the music plays loud); the last escape breaks them all
    layers: { name: "Layers", tool: "layers", defaults: { ...SLMusic.DEFAULTS },
      cats: [THEME,
        cat("song", "Song", "The music plays loud while the ball escapes and breaks layers, and goes quiet while it is trapped in the middle. The last escape breaks every layer left.", [{ t: "song" },
          { t: "timeline" }, { t: "drops" }, { t: "seg", id: "lyTarget", label: "Video length", options: [["30", "30 s"], ["45", "45 s"], ["60", "60 s"]] },
          A(R("lyVol", "Music volume")), A(R("lyLowVol", "Music volume while the ball is trapped"))]),
        cat("layers", "Ball", "How the ball moves, and how long its escapes last. It bounces freely: the rings turn so that their opening meets it at the right time.", [R("lySpeed", "Ball speed"), R("lyDropDur", "Escapes you add with a click: how long they last"),
          A(R("lyBall", "Ball size")), A(R("lyRate", "Layers broken per second")), A(R("lyGap", "Opening size")), A(R("lyRot", "Rotation speed")), A(R("lyTail", "Ending after the last escape: seconds (text and exit; from 2.5 s, then the visualiser)"))]),
        cat("colours", "Colours", "The colours of the layers and of the background.", [{ t: "lythemes" },
          A({ t: "colors", ids: ["lyColA", "lyColB", "lyColC", "lyBg"], label: "Your own three colours, then the background" })]),
        cat("text", "Text", "The text of the ending, and a hook above the ring if you want one (the reference has none: only the counter).", [{ t: "text", id: "lyEndText", label: "Text at the end", ph: "e.g. ESCAPED!" }, ...TEXT.items])] },
    grow: { name: "Grow", tool: "bounce", preset: 0, defaults: {},
      cats: [THEME,
        cat("ball", "Ball", "It grows at every bounce, until it fills the ring.", [R("bnGrow", "Growth per bounce"), R("bnSpeed", "Ball speed"), C("bnStrings", "Strings from the wall to the ball"),
          C("bnCount", "Bounce counter on the ball"), A(R("bnGravity", "Gravity")), A(R("bnBoost", "Faster at every bounce"))]),
        cat("arena", "Arena", "The ring and what is behind it.", [PALETTES, K("ringColor", "Ring colour"), K("bgColor", "Background colour")]),
        TEXT,
        cat("sound", "Sound", "Every bounce plays the next note of a scale.", [{ t: "own", id: "bnScale", label: "Scale" }, R("bnVol", "Note volume")])] },
  };
  // Spiral (spiral.js): a ring of spikes above a spiral track (online since 2026-12-09)
  VARIANTS.spiral = { name: "Spiral", tool: "spiral", defaults: { bgColor: "#04030a", ringColor: "#36e2ff", palette: "neon" },   // the colours of the references: black, cyan track, purple and pink teeth
    cats: [THEME,
      cat("ball", "Game", "Ball after ball dies on the spikes of the ring, closer and closer to the opening. Only one gets out, at the very end: the ring falls to dust, and the ball races down the spiral, faster and faster, breaking every tooth, into the sun, which bursts into balls. The video ends right there.",
        [{ t: "seg", id: "spLen", label: "Video length", options: [["30", "30 s"], ["45", "45 s"], ["60", "1 min"], ["75", "1 min 15"]] }, R("spBall", "Ball size (the track widens with it)"), C("spCount", "Ball counter")]),
      cat("arena", "Arena", "The track, its teeth and what is behind them. The spikes of the ring are always a rainbow; the teeth take three colours of the palette.", [PALETTES, K("ringColor", "Track colour"), K("bgColor", "Background colour")]),
      TEXT,
      cat("sound", "Sound", "Every bounce plays a bit of your own song, or the next note of a well-known tune (public domain, free to use). A ball that hits a spike cuts the sound dead, with a dull thud.", [{ t: "own", id: "spMusicBox", label: "Your music (every bounce plays it on from where it stopped; a spike stops it dead)" }, C("spMusBounce", "The music plays on each bounce in the ring"), C("spMusPause", "…and pauses when the ball comes down"), C("spMusRun", "The music plays during the runs in the spiral"), C("spMusEnd", "The music plays at the end"),
        { t: "own", id: "spMelody", label: "Melody, when there is no music of your own" }, R("spVol", "Volume")])] };
  const THEMES = [
    { k: "crusher", name: "Crusher", sub: "Balls multiply until the ring is full", img: "img/crusher.svg", variants: ["paddles", "horseshoes", "jaws", "wiper", "arms", "hooks"] },
    { k: "music", name: "Music", sub: "Your song opens up as the layers break", img: "img/music.svg", variants: ["layers"] },
    { k: "bounce", name: "Bounce", sub: "Every bounce: a bigger ball and a new note", img: "img/bounce.svg", variants: ["grow"] },
  ];
  THEMES.push({ k: "spiral", name: "Spiral", sub: "One ball escapes and races to the sun", img: "img/spiral.svg", variants: ["spiral"] });
  // Bite Force (bite.js, 2026-12-17): a simpler version of our most viral format (45M+ views in 7 days on TikTok,
  // Instagram and YouTube): animals bite harder and harder real objects, up to the ultimate one
  VARIANTS.bite = { name: "Bite Force", tool: "bite", defaults: {},
    cats: [THEME,
      cat("ball", "Game", "Animal after animal bites a tower of real objects, each one harder than the last, and stops at the first one it can't break. The ultimate object waits at the top: does anyone break it? Real bite forces, real breaking forces. Every Shuffle is a new video: new animals, new objects, a new room.",
        [S("bfPack", "Who bites", SLBite.PACK_NAMES),
          { t: "seg", id: "bfLen", label: "Video length", options: [["short", "30–40 s"], ["mid", "45–55 s"], ["long", "65–80 s"]] },
          { t: "seg", id: "bfEnd", label: "The ultimate object", options: [["rand", "Surprise"], ["yes", "It breaks"], ["no", "Nobody breaks it"]] },
          C("bfHuman", "A human bites first (people compare themselves and comment)"),
          A({ t: "seg", id: "bfSide", label: "The animal comes from", options: [["rand", "Either side"], ["left", "The left"], ["right", "The right"]] })]),
      cat("arena", "Room", "Where the bites happen: a real room in depth. Random gives each video its own room.", [S("bfSet", "Room", [["rand", "A different room each time"], ...SLBite.SET_NAMES.map((n, i) => [String(i), n])])]),
      TEXT,
      cat("sound", "Sound", "Real sound effects for every bite and every break. Add your own song if you want one: it plays under the bites, a little quieter at each bite.", [{ t: "own", id: "bfMusicBox", label: "Your music" },
        A(R("bfMusVol", "Music volume")), R("bfVol", "Sound volume"), A(C("bfBeat", "A beat under the bites (when there is no song)"))])] };
  THEMES.splice(1, 0, { k: "bite", name: "Bite Force", sub: "Our most viral format: 45M+ views in 7 days", img: "img/bite.jpg", variants: ["bite"] });   // second, right after Crusher (asked 2026-12-17)
  const themeOf = key => THEMES.find(t => t.variants.includes(key));
  let cur = "horseshoes", curCat = "theme", booted = false, touchedColours = false;
  const moreOpen = {}, segState = {};

  /* ------------------------------------------------------------ ready-made texts: a hook above the ring, a reason to comment
     or watch again below it. 10 of them are shown, drawn at random each time ("Other ideas" draws 10 more). */
  const TEXT_IDEAS = {   // one list per theme: a crusher text would make no sense on a Music or Bounce video
    crusher: [
      ["Keep your eye on the white ball 👀", "Comment the second it pops ⏱️"], ["Guess when the white ball pops 🤍", "Closest guess gets pinned 📌"],
      ["It all starts with one ball… 🫣", "How many at the end? Guess 👇"], ["1 ball. Total chaos 💥", "Rate the chaos from 1 to 10 🔥"],
      ["Will the ring hold? 😬", "Yes or no? 👇"], ["Team white or team colours? ⚪🌈", "Pick a side in the comments 👇"],
      ["Pick a colour before it starts 🎯", "Did yours make it? 🤞"], ["How full can it get? 🤯", "Guess the final count 👇"],
      ["From 1 ball to thousands 📈", "Watch it again from the start 🔁"], ["Stop scrolling. Watch it fill 🫧", "Tag someone who needs this 🏷️"],
      ["The ending got me 😮", "Did it get you too? 💬"], ["This ring is about to snap 💥", "Save it for the replay 📌"],
      ["Bet you can't look away 👀", "Still watching? Comment 👋"], ["Don't blink when it pops 😳", "Did you catch it? 👁️"],
      ["Satisfying level: 100 😍", "Your score from 1 to 10 👇"], ["Watch until it bursts 💥", "Send this to a friend 📲"],
      ["Wait for the white ball… 😳", "Comment the exact second ⏱️"],
      ["This is the most satisfying thing today 😌", "Agree? 👇"],
      ["Can you find the white ball? 🔍", "Comment when you spot it 👀"],
      ["Your brain on satisfying 🧠", "Rate it from 1 to 10 🔢"],
      ["I couldn't stop watching 🫠", "Could you? 👇"],
      ["Let's see how full it gets 🫧", "Guess the number 👇"],
      ["Wait for the chaos 😈", "Did it get crazy enough? 🔥"],
      ["Only 1% watch until the end 😮", "Comment if you made it 🏆"],
      ["Watch this before bed 🌙", "Sweet dreams 💤"],
      ["Pure chaos in 20 seconds 💥", "Watch it again 🔁"],
      ["The white ball is the main character 🤍", "Rooting for it? 👇"],
      ["Guess the second it pops ⏰", "Closest guess wins 🏆"],
      ["How many balls at the end? 🤔", "Write your guess 👇"],
      ["Don't skip… the end is crazy 🤯", "Send this to a friend 📲"],
      ["Your daily dose of satisfying 💊", "Follow for more ✨"],
      ["This ring has no chance 😬", "Was it close? 👇"],
      ["Stress? Gone. 😮‍💨", "Save it for later 📌"],
      ["Watch it multiply 📈", "Count with me 👇"],
      ["One pop changes everything 💥", "Did you see it? 👀"],
      ["POV: you can't look away 🫠", "Still here? Comment 👋"],
      ["It gets crazier every second 📈", "Comment 🔥 if it got you"],
      ["Rate this from 1 to 10 ⭐", "Be honest 👇"],
      ["You'll watch this twice 🔂", "Watched twice? Comment 2️⃣"],
      ["Wait for the crazy part 🤪", "Comment when it starts 🔥"],
      ["Calm… then chaos 🌀", "Which part did you prefer? 👇"],
      ["Is this the most satisfying video? 🏆", "Yes or no? 👇"],
      ["This gets me every time 😍", "Does it get you too? 💬"],
      ["The crushers never miss 😤", "Or do they? 👀"],
      ["Bet you blinked 👁️", "Watch it again 🔁"],
      ["Everything is fine… for now 🙂", "Comment when it stops being fine 😅"],
      ["When the ring is full… 😱", "Guess what happens 👇"],
      ["Watch the white ball closely 👀", "Did it survive? 🤞"],
      ["Too satisfying to scroll past 😌", "Like if you stopped 💜"],
      ["Just one more ball… 🫣", "Famous last words 💀"],
      ["Can it get any fuller? 🤯", "Tell me in the comments 👇"],
      ["Silence your mind 🧘", "Watch it again 🔁"],
      ["Wait for the explosion 💥", "Rate it from 1 to 10 🔥"],
      ["This one is different 👀", "Follow for part 2 🔁"],
      ["Tell me this isn't satisfying 😏", "I'll wait 👇"],
      ["Satisfying or stressful? 😬", "Comment your answer 👇"],
      ["Pick a ball and follow it 🎯", "Did it last? 🤞"],
      ["Lucky ball or doomed ball? 🍀", "Comment your bet 👇"],
      ["Ready? It starts slow… 🐢", "Then it doesn't 🚀"],
      ["Look at it fill up 😍", "Tag a friend who'd love this 🏷️"]],
    music: [
      ["Turn the sound ON 🔊", "Name this song 🎵"], ["Wait for the drop 🎧", "Did it hit? 🔥"],
      ["It escapes when the beat drops 🎶", "Which drop was the best? 👇"], ["Can it break every layer? 🌀", "Comment your guess 👇"],
      ["Headphones on 🎧", "Rate the vibe from 1 to 10 ✨"], ["Louder at every escape 📢", "Send it to someone who loves this song 💜"],
      ["Wait for 0… 😮‍💨", "Made it to zero? Comment ✅"], ["This song hits different here 🤯", "Which song next? 🎵"],
      ["Will it escape before the song ends? ⏳", "Yes or no? 👇"], ["Volume up. Trust me 🔊", "Watched it twice? Comment 2️⃣"],
      ["The last drop is unreal ✨", "Follow for the next song 🔁"], ["Only real fans know this song 🎤", "Comment the title 👇"],
      ["Sound ON for this one 🔊", "Who knows this song? 🎵"],
      ["Feel the beat 🎶", "Comment your favourite part 👇"],
      ["Every escape = louder music 📢", "Turn it up 🔊"],
      ["The drop at the end 😮‍💨", "Wait for it ⏳"],
      ["Let the music free it 🎵", "Did it escape? 👇"],
      ["This song was made for this 🎧", "Agree? 👇"],
      ["Close your eyes and listen 🎧", "Then open them at the end 👀"],
      ["Guess the song in 3 seconds 🎤", "Comment the title 👇"],
      ["When the beat drops… 💥", "Watch what happens 👀"],
      ["Count down to 0 with me ⏳", "Did we make it? ✅"],
      ["Your song, unlocked 🔓", "Which song next? 👇"],
      ["This is my new favourite song 💜", "What's yours? 👇"],
      ["It only escapes on the beat 🎶", "Did you notice? 👀"],
      ["Music lovers only 🎶", "Tag one 🏷️"],
      ["The best part of this song 🔥", "Agree? 👇"],
      ["Turn it up 🔊", "Then turn it up again 📢"],
      ["Layer by layer 🌀", "Until there's nothing left ✨"],
      ["Wait for the last escape 😳", "It breaks them all 💥"],
      ["Trapped… then free 🔓", "Watch it again 🔁"],
      ["This beat goes so hard 🔥", "Comment 🔥 if you agree"],
      ["Watch the music break free 🎵", "Rate it from 1 to 10 ⭐"],
      ["Name the artist 🎤", "Wrong answers only 😂"],
      ["Late night vibes 🌙", "Save it for later 📌"],
      ["Every layer is a beat 🥁", "Count them 👇"],
      ["This song + satisfying = 🤯", "Follow for more 🔁"],
      ["Headphones are a must 🎧", "Trust me 😌"],
      ["Song request? 🎵", "Comment it, I'll make it 👇"],
      ["The music gets louder… 📢", "Then everything breaks 💥"],
      ["This drop gave me chills 🥶", "Did you feel it? 👇"],
      ["Watch it sync with the beat 🎶", "So satisfying 😌"],
      ["It can't escape without the music 🎵", "Wait for the drop 🎧"],
      ["Free the ball 🔓", "Comment when it's free 👇"],
      ["Vibe check 🎶", "Rate the vibe ✨"],
      ["Sing along 🎤", "No one is watching 🙈"],
      ["This song lives in my head now 🧠", "Yours too? 👇"],
      ["Wait for the chorus 🎶", "Worth it 😮"],
      ["The beat decides everything 🥁", "Watch closely 👀"],
      ["Can't stop replaying this 🔁", "Watched it twice? 2️⃣"]],
    bounce: [
      ["Every bounce plays a note 🎵", "Sound on, trust me 🔊"], ["Watch it grow until it fills the ring 🫧", "Count the bounces 👇"],
      ["How many bounces to fill the ring? 🤔", "Comment your guess 👇"], ["From tiny to massive 📈", "Watch until it can't move 😮"],
      ["Bigger at every bounce 🟢", "Tag a friend who'd love this 🏷️"], ["The last bounce is so satisfying 😌", "Rate it from 1 to 10 👇"],
      ["Wait until it gets stuck 😳", "Did you see it coming? 👀"], ["Bet you can't guess the last note 🎹", "Write your guess 👇"],
      ["Watch it fill the whole ring 🌀", "Watch it again from the start 🔁"], ["Relax and listen 🌙", "Follow for daily satisfying 🔁"],
      ["Each bounce is a note 🎹", "Can you hear the melody? 🎶"],
      ["It keeps getting bigger 😳", "Where will it stop? 👇"],
      ["Small ball, big dreams 🌟", "Watch it grow 📈"],
      ["Guess the final size 🤔", "Comment your guess 👇"],
      ["Bounce. Grow. Repeat. 🔁", "So satisfying 😌"],
      ["Listen to it grow 🔊", "Sound on 🎵"],
      ["It's running out of space 😬", "Watch until the end 👀"],
      ["Will it fill the ring? 🌀", "Yes or no? 👇"],
      ["This sound is so relaxing 😌", "Save it for later 📌"],
      ["Count every bounce 🔢", "What did you get? 👇"],
      ["The ring is getting small 😳", "Or is the ball getting big? 🤔"],
      ["Wait for the last note 🎹", "So satisfying ✨"],
      ["Bigger… and bigger… 📈", "Until it can't 😮"],
      ["Stay until it stops 🛑", "Did you make it? ✅"],
      ["Turn the sound on 🔊", "Every bounce sings 🎶"],
      ["From a dot to the whole ring 🫧", "Watch it again 🔁"],
      ["This is oddly satisfying 😌", "Agree? 👇"],
      ["Hear the notes go up 🎵", "Rate the sound from 1 to 10 ⭐"],
      ["Can't stop watching it grow 🫠", "Neither can I 👇"],
      ["It started so small 🥹", "Look at it now 📈"],
      ["Relax and watch it grow 🧘", "Follow for more 🔁"],
      ["Guess how many bounces 🎯", "Closest guess gets pinned 📌"],
      ["Every bounce counts ⭐", "Comment your count 👇"],
      ["It's getting tight in there 😬", "Watch until it's stuck 😮"],
      ["Music made of bounces 🎹", "Which note was your favourite? 👇"],
      ["Wait for the final bounce 😳", "Worth it ✨"],
      ["Your brain will love this 🧠", "Watch it twice 🔂"],
      ["Pure satisfaction 😍", "Tag someone who needs it 🏷️"],
      ["The perfect bedtime video 🌙", "Sweet dreams 💤"],
      ["Faster… bigger… louder 🔊", "Did it get you? 👇"],
      ["Watch the ball take over 🟢", "Rate it from 1 to 10 🔢"],
      ["How big can it get? 🤯", "Comment your guess 👇"],
      ["It never stops growing 📈", "Until the end 👀"],
      ["Sound on and watch 🎧", "Thank me later 😌"]]};
  TEXT_IDEAS.bite = [
    ["Who has the strongest bite? 🦷", "Could you break the first one? 👇"], ["Can anyone break it? 😳", "Comment your guess 👇"],
    ["Wait for the last one 😳", "Which one surprised you? 👇"], ["Real bite forces 🦷", "What can YOU bite through? 👇"],
    ["Nobody expected this one 😱", "Guess before the end 👇"], ["Bite force ranked 🦷", "Your animal in the comments 👇"]];
  TEXT_IDEAS.spiral = [
    ["How many balls to break every plate? 🤔", "Comment your guess 👇"], ["Watch until the last plate 😳", "Worth it ✨"],
    ["The spikes take most of them 💀", "Count the survivors 👇"], ["Every ball gets a little further 📈", "Wait for the end 👀"],
    ["Guess the final number 🎯", "Closest guess gets pinned 📌"], ["This spiral is so satisfying 😌", "Rate it from 1 to 10 👇"]];
  // emojis offered under every text field (a computer has no emoji keyboard): the first ones are shown, the rest behind "+"
  const EMOJIS = "😳 🔥 💥 👀 👇 😮 🤯 😍 ⏳ 🔊 🎵 ✨ 😱 😂 🥹 😌 😮‍💨 🫣 🤔 😬 🤞 🙏 💀 🫠 😤 🥳 🤍 💜 💙 💚 ❤️ 🖤 ⚪ 🌈 🫧 🌀 🎯 🎧 🎶 🎹 🎤 📢 ⏱️ ⏰ 📈 📌 🔁 🏆 ✅ ❌ ⚠️ 💯 🔢 💬 📲 🏷️ 👋 👏 💪 🧘 🌙 ⭐ ⚡ 🍀 🍬 🎉".split(" ");
  // "Other ideas" deals from a shuffled deck: no text comes back before the whole list of the theme has been shown
  const ideaDecks = {};
  function drawIdeas(k, n) {
    const all = TEXT_IDEAS[k] || TEXT_IDEAS.crusher, out = [];
    let deck = ideaDecks[k] || [];
    while (out.length < n) {
      if (!deck.length) deck = shuffled(all).filter(x => !out.includes(x));   // a new round: never twice on the same screen
      if (!deck.length) break;
      out.push(deck.pop());
    }
    ideaDecks[k] = deck;
    return out;
  }
  const shuffled = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

  /* ------------------------------------------------------------ ready-made sounds for the pops and for the burst: recordings
     from Freesound under CC0 (free to use, see sons/CREDITS.md), cut and set to the loudness of the engine's own sounds.
     "Classic" is the engine's sound. A file is only loaded when it is chosen. */
  const POP_SOUNDS = [["classic", "Classic"], ["balloon", "Balloon"], ["bubble", "Bubble"], ["squish", "Squish"], ["cork", "Cork"], ["pop", "Pop"]];
  const BURST_SOUNDS = [["classic", "Classic"], ["boom", "Boom"], ["shatter", "Shatter"], ["firework", "Firework"], ["whoosh", "Whoosh"], ["thunder", "Thunder"]];
  const soundFiles = new Map();
  const soundFile = (kind, id) => { const k = kind + "-" + id; if (!soundFiles.has(k)) soundFiles.set(k, fetch("sons/" + k + ".mp3").then(r => { if (!r.ok) throw new Error(k); return r.arrayBuffer(); })); return soundFiles.get(k).then(b => b.slice(0)); };
  const mono48 = async raw => { const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(raw); const n = buf.length, m = new Float32Array(n); for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) m[i] += d[i] / buf.numberOfChannels; } return m; };
  let sounds = { pop: "classic", burst: "classic" };
  try { Object.assign(sounds, JSON.parse(get("sl-sounds", "{}"))); } catch {}
  for (const [k, list] of [["pop", POP_SOUNDS], ["burst", BURST_SOUNDS]]) if (sounds[k] !== "own" && !list.some(x => x[0] === sounds[k])) sounds[k] = "classic";   // a sound that no longer exists
  function burstBuffer() { const ch = customExpl || makeExplosion(audioCtx.sampleRate); explosionBuffer = audioCtx.createBuffer(1, ch.length, audioCtx.sampleRate); explosionBuffer.copyToChannel(ch, 0); explosionBuffer.slFrom = customExpl; }
  { const base = window.ensureAudio; window.ensureAudio = async function () { await base(); if (customExpl && explosionBuffer && explosionBuffer.slFrom !== customExpl) burstBuffer(); }; }   // the engine makes its own burst when the sound starts
  async function useSound(kind, id, hear) {
    sounds[kind] = id; put("sl-sounds", JSON.stringify(sounds));
    if (hear && !muted) await ensureAudio().catch(() => {});
    try {
      if (kind === "pop") { popRaw = id === "classic" ? b64ToBuf(POP_B64) : await soundFile("pop", id); popBuffer = audioCtx ? await audioCtx.decodeAudioData(popRaw.slice(0)) : null; }
      else { customExpl = id === "classic" ? null : await mono48(await soundFile("burst", id)); if (audioCtx) burstBuffer(); else explosionBuffer = null; }
    } catch { return; }   // the file could not be read: the sound in use stays
    if (sounds[kind] !== id) return;   // another sound was chosen meanwhile
    if (hear && !muted && audioCtx) {   // let it be heard once
      const src = audioCtx.createBufferSource(), gn = audioCtx.createGain(), P = getParams();
      src.buffer = kind === "pop" ? popBuffer : explosionBuffer; gn.gain.value = kind === "pop" ? P.popVol : P.explVol; src.connect(gn).connect(audioCtx.destination); src.start();
    }
  }
  for (const k of ["pop", "burst"]) if (sounds[k] !== "classic" && sounds[k] !== "own") useSound(k, sounds[k], false);

  /* ------------------------------------------------------------ kinds of balls: three of the engine's (classic, glass,
     kinetic sand: they keep their own drawing and sound) and three drawn here (bubble, jelly, balloon). Choosing one
     also sets its pop sound (the Sound tab can change it afterwards). The same choice for the three crushers. */
  const BALL_TYPES = [["balls", "Classic", "classic"], ["glass", "Glass", null], ["sand", "Sand", null], ["bubble", "Bubble", "bubble"], ["jelly", "Jelly", "squish"], ["balloon", "Balloon", "balloon"]];
  const OWN_BALLS = new Set(["bubble", "jelly", "balloon"]);
  let ballType = get("sl-ball", "") || $("look").value || "balls";
  if (!BALL_TYPES.some(b => b[0] === ballType)) ballType = "balls";
  { const base = window.getParams; window.getParams = function () { const P = base(); if (!P.layers && !P.fn) P.look = ballType; return P; }; }
  function setBallType(k) {
    ballType = k; put("sl-ball", k);
    if (!OWN_BALLS.has(k)) $("look").value = k;   // the engine's own kinds: its control too
    const snd = (BALL_TYPES.find(b => b[0] === k) || [])[2];
    if (snd) { useSound("pop", snd, false); tune.querySelectorAll(".sounds[data-kind=pop] button").forEach((b, i) => b.setAttribute("aria-pressed", POP_SOUNDS[i][0] === snd)); }
    onParamsChanged("look");
  }
  const rgba = (c, a) => { const m = String(c).match(/^#?([0-9a-f]{6})$/i); if (!m) return c; const v = parseInt(m[1], 16); return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`; };
  const norm = document.createElement("canvas").getContext("2d");
  const toHex = c => { norm.fillStyle = "#000000"; norm.fillStyle = c; return /^#[0-9a-f]{6}$/i.test(norm.fillStyle) ? norm.fillStyle : "#ffffff"; };   // any colour (hsl(), rgb()...) as #rrggbb
  function ownBall(g, m, BR, col, kind) {   // one ball of the kinds drawn here, centre (m, m), radius BR
    col = toHex(col);
    if (kind === "bubble") {   // a soap bubble: almost clear, a rainbow rim, a window of light
      g.fillStyle = rgba(col, 0.13); g.beginPath(); g.arc(m, m, BR, 0, TAU); g.fill();
      const rim = g.createLinearGradient(m - BR, m - BR, m + BR, m + BR);
      rim.addColorStop(0, "#9ff6ff"); rim.addColorStop(0.35, col); rim.addColorStop(0.65, "#ffb3f2"); rim.addColorStop(1, "#fff7a8");
      g.strokeStyle = rim; g.lineWidth = Math.max(1, BR * 0.14); g.beginPath(); g.arc(m, m, BR * 0.93, 0, TAU); g.stroke();
      g.strokeStyle = "rgba(255,255,255,0.85)"; g.lineWidth = Math.max(1, BR * 0.12); g.lineCap = "round";
      g.beginPath(); g.arc(m, m, BR * 0.68, Math.PI * 1.1, Math.PI * 1.45); g.stroke();
      g.fillStyle = "rgba(255,255,255,0.9)"; g.beginPath(); g.arc(m + BR * 0.38, m + BR * 0.34, BR * 0.1, 0, TAU); g.fill();
    } else if (kind === "jelly") {   // a jelly ball: see-through colour, lighter inside, a wet shine
      const body = g.createRadialGradient(m - BR * 0.2, m - BR * 0.25, BR * 0.1, m, m, BR);
      body.addColorStop(0, rgba(mixHex(col, "#ffffff", 0.45), 0.95)); body.addColorStop(0.7, rgba(col, 0.82)); body.addColorStop(1, rgba(mixHex(col, "#000000", 0.35), 0.9));
      g.shadowColor = col; g.shadowBlur = BR * 0.6; g.fillStyle = body; g.beginPath(); g.arc(m, m, BR, 0, TAU); g.fill(); g.shadowBlur = 0;
      g.fillStyle = "rgba(255,255,255,0.75)"; g.beginPath(); g.ellipse(m - BR * 0.32, m - BR * 0.42, BR * 0.36, BR * 0.17, -0.5, 0, TAU); g.fill();
      g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.arc(m + BR * 0.35, m + BR * 0.3, BR * 0.14, 0, TAU); g.fill();
    } else {   // a balloon: a glossy body, a little knot underneath
      const ry = BR * 0.95, rx = BR * 0.84, cy = m - BR * 0.06;
      g.fillStyle = mixHex(col, "#000000", 0.25); g.beginPath(); g.moveTo(m, cy + ry - 1); g.lineTo(m - BR * 0.14, m + BR); g.lineTo(m + BR * 0.14, m + BR); g.closePath(); g.fill();
      const body = g.createRadialGradient(m - rx * 0.35, cy - ry * 0.4, BR * 0.05, m, cy, ry);
      body.addColorStop(0, mixHex(col, "#ffffff", 0.55)); body.addColorStop(0.45, col); body.addColorStop(1, mixHex(col, "#000000", 0.4));
      g.fillStyle = body; g.beginPath(); g.ellipse(m, cy, rx, ry, 0, 0, TAU); g.fill();
      g.fillStyle = "rgba(255,255,255,0.8)"; g.beginPath(); g.ellipse(m - rx * 0.38, cy - ry * 0.42, rx * 0.16, ry * 0.26, -0.45, 0, TAU); g.fill();
    }
  }
  { const base = Renderer.prototype.prepare;   // the engine draws one picture per colour; for the kinds drawn here they are drawn again
    Renderer.prototype.prepare = function (P, sim) {
      const was = this.key; base.call(this, P, sim);
      if (this.key === was || !OWN_BALLS.has(P.look) || !this.sprites) return;
      const BR = sim.BR, S = this.S;
      this.sprites = this.colors.map(col => { const c = document.createElement("canvas"); c.width = c.height = S; ownBall(c.getContext("2d"), S / 2, BR, col, P.look); return c; });
    };
  }
  function ballPreviews() {   // the pictures of the kinds of balls, in the colours in use
    const cols = paletteColors(getParams()), pick = [cols[0], cols[Math.floor(cols.length / 2)], cols[cols.length - 1]];
    tune.querySelectorAll(".balltypes button").forEach(b => {
      const cv = b.querySelector("canvas"), g = cv.getContext("2d"), k = b.dataset.v, BR = 21, spots = [[38, 76], [82, 76], [60, 42]];
      g.clearRect(0, 0, cv.width, cv.height);
      pick.forEach((col, i) => {
        const S = Math.ceil(BR * 3.2) + 4, c = document.createElement("canvas"); c.width = c.height = S; const cg = c.getContext("2d"), m = S / 2;
        if (k === "glass") glassSprite(cg, m, BR, col); else if (k === "sand") sandSprite(cg, m, BR, col);
        else if (OWN_BALLS.has(k)) ownBall(cg, m, BR, col, k);
        else { cg.shadowColor = col; cg.shadowBlur = BR * 0.9; cg.fillStyle = col; cg.beginPath(); cg.arc(m, m, BR, 0, TAU); cg.fill(); cg.shadowBlur = 0; const hl = cg.createRadialGradient(m - BR * 0.36, m - BR * 0.4, 0, m - BR * 0.36, m - BR * 0.4, BR * 0.75); hl.addColorStop(0, "rgba(255,255,255,0.95)"); hl.addColorStop(1, "rgba(255,255,255,0)"); cg.fillStyle = hl; cg.beginPath(); cg.arc(m, m, BR, 0, TAU); cg.fill(); }
        g.drawImage(c, spots[i][0] - m, spots[i][1] - m);
      });
    });
  }
  if (sounds.burst !== "classic") useSound("burst", sounds.burst, false);
  $("popFile").addEventListener("change", () => { sounds.pop = "own"; put("sl-sounds", JSON.stringify(sounds)); tune.querySelectorAll(".sounds[data-kind=pop] button").forEach(b => b.setAttribute("aria-pressed", "false")); });
  $("explFile").addEventListener("change", () => { sounds.burst = "own"; put("sl-sounds", JSON.stringify(sounds)); tune.querySelectorAll(".sounds[data-kind=burst] button").forEach(b => b.setAttribute("aria-pressed", "false")); });
  $("explReset").addEventListener("click", () => { sounds.burst = "classic"; put("sl-sounds", JSON.stringify(sounds)); });

  /* a small picture of each crusher, drawn by the engine itself with the colours in use */
  const thumbs = new Map();
  function crusherThumb(cv, k) {
    const P0 = getParams(), P = { ...P0, ...VARIANTS[k].defaults, steel: P0.steel, bgColor: P0.bgColor, ringColor: P0.ringColor, rGlow: P0.rGlow, palette: P0.palette, firstMin: 0, textTop: "", textBot: "", seed: 7 };
    const key = JSON.stringify([k, P.steel, P.bgColor, P.ringColor, P.rGlow, P.palette, STEEL[P.steel]]);
    let img = thumbs.get(key);
    if (!img) {
      const off = document.createElement("canvas"); off.width = W; off.height = H;
      const s = makeSim(P); for (let i = 0; i < 40; i++) s.step(); const rd = new Renderer(off); rd.isInner = true; rd.draw(s);   // isInner: no watermark in the little picture
      img = document.createElement("canvas"); img.width = img.height = 200; const side = 2 * (430 + 100);   // room around the ring for the jaws' mounts, which stand outside it   // the engine's ring is 430 px (its R, hidden here by the R() of this file)
      img.getContext("2d").drawImage(off, CX - side / 2, CY - side / 2, side, side, 0, 0, 200, 200);
      if (thumbs.size > 30) thumbs.clear(); thumbs.set(key, img);
    }
    const g = cv.getContext("2d"); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
  }
  const redrawThumbs = () => setTimeout(() => document.querySelectorAll(".imgs.mechs canvas").forEach(cv => crusherThumb(cv, cv.dataset.k)), 0);

  /* ------------------------------------------------------------ building the menu and the panel of the chosen category */
  const tune = $("slTune"), hold = $("slHold"), nav = $("slNav");
  const locked = () => FREE_EXPORT && !paid();   // the "Pro" marks of the panel: only with the old free plan (FREE_EXPORT)
  const proTag = () => locked() ? el("b", { class: "protag", text: "Pro" }) : null;
  function borrow(id) { const e = $(id); if (e) e.classList.add("sl-b"); return e; }   // an engine control, shown in our panel
  function giveBack() { for (const e of [...tune.querySelectorAll(".sl-b")]) hold.append(e); tune.textContent = ""; }
  // the engine redraws its 14 text-style previews after every change of theme, palette or colour (5 to 12 ms on a
  // computer, four times more on a phone), even when they are not on screen: here only when the Text panel shows them
  { const base = window.renderTextStyles;
    window.renderTextStyles = function () {
      const box = $("tstyles"); if (!box || !tune.contains(box)) return;
      const r = base(), free = !locked();
      [...box.children].forEach((b, i) => b.classList.toggle("pro", !free && !!TEXT_STYLES[i] && !FREE_STYLES.includes(TEXT_STYLES[i].id)));
      return r;
    };
  }
  function accent() {
    const P = getParams(), c = VARIANTS[cur].tool === "layers" ? (P.lyRainbow ? "#ff3d8b" : P.lyColA) : P.ringColor;
    document.documentElement.style.setProperty("--accent", c);
  }
  function markPals() {   // which ready-made palette matches the colours in use
    const P = getParams();
    tune.querySelectorAll(".pals[data-kind=pal] button").forEach((b, i) => { const p = PRESETS[i]; b.setAttribute("aria-pressed", P.bgColor === p.bg && P.ringColor === p.ring && P.palette === p.pal); });
  }
  function syncMirrors() { tune.querySelectorAll("select[data-src]").forEach(s => { s.value = $(s.dataset.src).value; }); }
  function paletteButtons() {
    const box = el("div", { class: "pals", role: "group", "aria-label": "Palette", "data-kind": "pal" });
    PRESETS.forEach((p, i) => {
      const b = el("button", { type: "button", "aria-pressed": "false", style: `--c1:${p.ring};--c2:${p.spoke};--c0:${p.bg}` }, el("i"), PAL_NAMES[i] || p.name);
      b.addEventListener("click", () => { touchedColours = true; document.querySelectorAll("#presets button")[i].click(); markPals(); syncMirrors(); accent(); redrawThumbs(); linePreviews(); ballPreviews(); });
      if (locked() && i >= FREE_PALS) b.classList.add("pro");
      box.append(b);
    });
    return box;
  }
  const layerThemes = () => { const D = SLMusic.DEFAULTS; return [["Aurora", D.lyColA, D.lyColB, D.lyColC, D.lyBg], ...LY_THEMES.map((t, i) => [LY_NAMES[i] || t[0], t[1], t[2], t[3], t[4]])]; };
  function applyLayerTheme(t) {
    if ($("lyRainbow").checked) setv("lyRainbow", false);
    ["lyColA", "lyColB", "lyColC", "lyBg"].forEach((id, k) => setv(id, t[k + 1]));
  }
  function layerThemeButtons() {   // the colours of the reference video first, then the engine's themes
    const box = el("div", { class: "pals", role: "group", "aria-label": "Layer colours" });
    const list = layerThemes();
    const now = () => ["lyColA", "lyColB", "lyColC", "lyBg"].map(id => $(id).value.toLowerCase()).join();
    for (const t of list) {
      const b = el("button", { type: "button", "aria-pressed": now() === t.slice(1).join().toLowerCase(), style: `--c1:${t[1]};--c2:${t[2]};--c0:${t[4]}` }, el("i"), t[0]);
      b.addEventListener("click", () => {
        applyLayerTheme(t);
        box.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); accent();
      });
      box.append(b);
    }
    return box;
  }
  function emojiBar(ta) {   // a tap puts the emoji where the cursor is, without opening the phone keyboard
    const box = el("div", { class: "emojis", role: "group", "aria-label": "Add an emoji" }), more = el("button", { type: "button", class: "emo-more", "aria-expanded": "false", title: "More emojis" }, "+");
    const add = e => {
      const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a, before = ta.value.slice(0, a);
      const t = (before && !/\s$/.test(before) ? " " : "") + e;
      ta.setRangeText(t, a, b, "end"); ta.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const fill = n => { box.textContent = ""; for (const e of EMOJIS.slice(0, n)) { const b = el("button", { type: "button", "aria-label": e }, e); b.addEventListener("click", () => add(e)); box.append(b); } box.append(more); };
    more.addEventListener("click", () => { const open = more.getAttribute("aria-expanded") !== "true"; more.setAttribute("aria-expanded", open); more.textContent = open ? "−" : "+"; fill(open ? EMOJIS.length : 6); });
    fill(6);
    return box;
  }
  function pickButtons(cls, label, options, now, onPick) {   // options: [value, title, description?]
    const box = el("div", { class: cls, role: "group", "aria-label": label });
    for (const [v, title, desc] of options) {
      const b = el("button", { type: "button", "aria-pressed": v === now }, desc ? el("b", { text: title }) : title, desc ? el("small", { text: desc }) : null);
      b.addEventListener("click", () => { if (onPick(v) === false) return; box.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); });
      box.append(b);
    }
    return box;
  }
  function item(it) {
    if (it.t === "range") {
      const inp = borrow(it.id), out = borrow("o_" + it.id); return el("div", { class: "row" }, el("label", { for: it.id, text: it.label }), out, inp);
    }
    if (it.t === "check") return el("div", { class: "line" }, el("label", null, borrow(it.id), it.label));
    if (it.t === "color") return el("div", { class: "line between" }, el("label", { for: it.id, text: it.label }), borrow(it.id));
    if (it.t === "colorcheck") return el("div", { class: "line between" }, el("label", null, borrow(it.check), it.label), borrow(it.color));
    if (it.t === "colors") { const d = el("div", { class: "line" }); for (const id of it.ids) d.append(borrow(id)); return el("div", { class: "field" }, it.label, d); }
    if (it.t === "text") {
      const ta = borrow(it.id), th = themeOf(cur).k, ex = (TEXT_IDEAS[th] || [])[0];
      ta.placeholder = ex && (it.id === "textTop" || it.id === "textBot") ? "e.g. " + ex[it.id === "textTop" ? 0 : 1] : it.ph;
      return el("div", { class: "field" }, el("label", { for: it.id, text: it.label }), ta, emojiBar(ta));
    }
    if (it.t === "styles") return el("div", { class: "field" }, "Text style", borrow("tstyles"));
    if (it.t === "handle") {   // the person's own @name under the ring, instead of our watermark
      const inp = el("input", { type: "text", maxlength: "30", placeholder: "@yourname", autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
      inp.value = handleText;
      inp.addEventListener("input", () => { handleText = inp.value.trim().slice(0, 30); put(HKEY, handleText); planHint(); if (!playing) renderer.draw(sim); });
      return el("label", { class: "field" }, el("span", null, "Your @name on the video ", proTag()), el("span", { class: "sl-hint", text: "Shown under the ring, instead of our watermark." }), inp);
    }
    if (it.t === "promo") {   // the promo line under the ring, on or off
      const cb = el("input", { type: "checkbox" }); cb.checked = promoOn;
      cb.addEventListener("change", () => { promoOn = cb.checked; put("sl-promo", promoOn ? "1" : ""); if (!playing) renderer.draw(sim); });
      return el("div", { class: "line" }, el("label", null, cb, "Promo line: “Made with satisfyinglaboratory.com · Try it for free · Link in bio”"));
    }
    if (it.t === "bgfx") {   // the animated background: off, random (another one for every video), or one picked in the list
      const B = BGFX, name = id => BG_NAMES[id] || id || "…";
      const press = (box, v) => box.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x.dataset.v === String(v)));
      const mk = (cls, label, options, now, onPick) => {
        const box = el("div", { class: cls, role: "group", "aria-label": label });
        for (const [v, title, desc] of options) {
          const b = el("button", { type: "button", "aria-pressed": String(v) === String(now), "data-v": v }, desc ? el("b", { text: title }) : title, desc ? el("small", { text: desc }) : null);
          b.addEventListener("click", () => { press(box, v); onPick(v); }); box.append(b);
        }
        return box;
      };
      const status = el("p", { class: "sl-hint", role: "status" }), again = el("button", { type: "button", class: "sl-btn", text: "Another one" });
      const grid = el("div", { class: "grid9 bgs", role: "group", "aria-label": "All the backgrounds" });
      const sync = () => {
        const id = B.mode === "pick" ? B.kind : B.shown;
        status.textContent = B.mode === "none" ? "No animated background: the plain colour."
          : B.mode === "pick" ? "Always " + name(id) + ". Its layout still changes a little from one video to the next."
          : "This video: " + name(id) + ". Your next video gets another one.";
        again.hidden = B.mode !== "random"; fStrength.hidden = fCycle.hidden = fSpeed.hidden = fColours.hidden = B.mode === "none";
        press(modes, B.mode); grid.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", B.mode !== "none" && x.dataset.v === id));
      };
      const changed = () => { bgSave(); if (!playing) renderer.draw(sim); sync(); planHint(); };
      const modes = mk("choices", "Animated background", [["none", "None", "The plain colour"], ["random", "Random", "Another background for every video"], ["pick", "My pick", "Always the one you choose below"]], B.mode,
        v => { B.mode = v; if (v === "pick" && B.shown) B.kind = B.shown; changed(); });
      const fStrength = el("div", { class: "field" }, "Strength", mk("seg", "Strength", [["0", "Subtle"], ["1", "Normal"], ["2", "Strong"]], B.level, v => { B.level = +v; changed(); }));
      // colours: the ambiance's two colours, or the whole rainbow drifting across the background (the little pictures follow)
      const fColours = el("div", { class: "field" }, "Colours", mk("seg", "Colours", [["0", "My ambiance"], ["1", "Rainbow"]], B.rainbow ? "1" : "0", v => { B.rainbow = v === "1"; changed(); i = 0; setTimeout(step, 0); }));
      const fCycle = el("div", { class: "field" }, "Change during the video", mk("seg", "Change during the video", [["0", "No"], ["20", "Every 20 s"], ["10", "Every 10 s"]], B.cycle, v => { B.cycle = +v; changed(); }));
      // how fast the background moves: its own clock, from 4 times slower to 4 times faster than the video
      const spIn = el("input", { type: "range", id: "slBgSpeed", min: "0.25", max: "4", step: "0.05" }), spOut = el("output", { for: "slBgSpeed" });
      const spShow = () => { spOut.textContent = "× " + (+B.speed || 1).toFixed(2); };
      spIn.value = +B.speed || 1; spShow();
      spIn.addEventListener("input", () => { B.speed = +spIn.value; spShow(); if (!playing) renderer.draw(sim); });
      spIn.addEventListener("change", bgSave);
      const fSpeed = el("div", { class: "row" }, el("label", { for: "slBgSpeed", text: "Speed of the background" }), spOut, spIn);
      again.addEventListener("click", () => { B.nonce = (B.nonce | 0) + 1; changed(); });
      for (const K of BG_KINDS) {
        const b = el("button", { type: "button", "data-v": K.id, title: name(K.id) }, el("canvas", { width: 162, height: 288 }), el("span", { text: name(K.id) }));
        b.addEventListener("click", () => { B.mode = "pick"; B.kind = K.id; changed(); });
        grid.append(b);
      }
      // the little pictures: drawn three at a time once the panel is on screen, so that the tap answers at once
      const P = getParams(); let i = 0;
      const step = () => { if (!grid.isConnected) return; for (const end = Math.min(BG_KINDS.length, i + 3); i < end; i++) bgFxThumb(i, grid.children[i].firstChild, P); if (i < BG_KINDS.length) setTimeout(step, 0); };
      setTimeout(step, 30);
      B.onShown = () => { if (status.isConnected) sync(); };
      sync();
      const frag = document.createDocumentFragment();
      frag.append(el("div", { class: "field" }, el("span", null, "Animated background ", FREE_BG ? null : proTag()), modes, status, el("div", { class: "line" }, again)), fColours, fStrength, fSpeed, fCycle,
        el("div", { class: "field bgsf" }, "All the backgrounds, in your colours. Tap one to keep it.", grid));
      return frag;
    }
    if (it.t === "own") return el("label", { class: "field" }, it.label, borrow(it.id));
    if (it.t === "file") {
      const d = el("div", { class: "field" }, it.label, borrow(it.id));
      if (it.reset) { const r = borrow(it.reset); r.textContent = "Back to the built-in sound"; r.className = "sl-btn sl-b small"; d.append(r); }
      return d;
    }
    if (it.t === "palettes") { const box = paletteButtons(); setTimeout(markPals, 0); return el("div", { class: "field" }, "Colours", el("span", { class: "sl-hint", text: "One tap sets the ring, the background, the balls and the metal." }), box); }
    if (it.t === "lythemes") return layerThemeButtons();
    if (it.t === "themes") {
      const box = el("div", { class: "themes", role: "group", "aria-label": "Theme" });
      for (const th of THEMES) {
        const b = el("button", { type: "button", "aria-pressed": themeOf(cur) === th }, el("img", { src: th.img, alt: "" }), el("span", null, el("b", { text: th.name }), el("small", { text: th.sub })));
        b.addEventListener("click", () => { if (!busy && themeOf(cur) !== th) choose(th.variants.find(k => FREE_KINDS.includes(k)) || th.variants[0], true); });
        if (locked() && !th.variants.some(k => FREE_KINDS.includes(k))) b.classList.add("pro");
        box.append(b);
      }
      return box;
    }
    if (it.t === "ideas") {   // ready-made texts: one tap fills the text above and the text below
      const box = el("div", { class: "choices ideas", role: "group", "aria-label": "Ready-made texts" }), more = el("button", { type: "button", class: "sl-btn small" }, "Other ideas");
      const fill = () => {
        box.textContent = "";
        for (const [top, bot] of drawIdeas(themeOf(cur).k, 10)) {
          const b = el("button", { type: "button" }, el("b", { text: top }), el("small", { text: bot }));
          b.addEventListener("click", () => { setv("textTop", top); setv("textBot", bot); });
          box.append(b);
        }
      };
      more.addEventListener("click", fill); fill();
      return el("div", { class: "field" }, "Ready-made texts: tap one to use it above and below the ring", box, more);
    }
    if (it.t === "sound") {   // the ready-made sounds: tap to choose, and to hear it
      const list = it.kind === "pop" ? POP_SOUNDS : BURST_SOUNDS, box = el("div", { class: "seg wrap sounds", role: "group", "aria-label": it.kind === "pop" ? "Pop sound" : "Burst sound" });
      box.dataset.kind = it.kind;
      for (const [k, name] of list) {
        const b = el("button", { type: "button", "aria-pressed": sounds[it.kind] === k }, name);
        b.addEventListener("click", () => { box.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); useSound(it.kind, k, true); });
        box.append(b);
      }
      return el("div", { class: "field" }, it.kind === "pop" ? "Pop sound (tap to hear it)" : "Burst sound (tap to hear it)", box);
    }
    if (it.t === "lines") {   // the look of the arena's line: 3 x 3, each one drawn in the colours in use
      const box = el("div", { class: "grid9 lines", role: "group", "aria-label": "Look of the arena" }), P = getParams();
      for (const [k, name] of SLArena.STYLES) {
        const cv = el("canvas", { width: 160, height: 160 }), b = el("button", { type: "button", "aria-pressed": SLArena.state.style === k, title: name }, cv, el("span", { text: name }));
        cv.dataset.style = k; SLArena.stylePreview(cv, k, P.ringColor, P.rGlow || "#ffffff");
        b.addEventListener("click", () => { SLArena.set("style", k); box.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); });
        box.append(b);
      }
      return el("div", { class: "field" }, "Arena theme", box);
    }
    if (it.t === "balltypes") {   // the kind of balls, each drawn as it will look
      const box = el("div", { class: "imgs balltypes", role: "group", "aria-label": "Kind of balls" });
      for (const [k, name] of BALL_TYPES) {
        const cv = el("canvas", { width: 120, height: 120 }), b = el("button", { type: "button", "aria-pressed": ballType === k, title: name }, cv, el("span", { text: name }));
        b.dataset.v = k; b.addEventListener("click", () => { setBallType(k); box.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); });
        box.append(b);
      }
      setTimeout(ballPreviews, 0);
      return el("div", { class: "field" }, "Kind of balls (each has its own pop sound)", box);
    }
    if (it.t === "mechs") {   // a picture of each crusher instead of its name
      const box = el("div", { class: "imgs mechs", role: "group", "aria-label": "Kind of crusher" });
      for (const k of themeOf(cur).variants) {
        const cv = el("canvas", { width: 200, height: 200 }); cv.dataset.k = k;
        const b = el("button", { type: "button", "aria-pressed": k === cur, title: VARIANTS[k].name, "aria-label": VARIANTS[k].name }, cv);
        b.addEventListener("click", () => { if (busy || k === cur) return; choose(k, true); });
        if (locked() && !FREE_KINDS.includes(k)) b.classList.add("pro");
        box.append(b);
      }
      redrawThumbs();
      return el("div", { class: "field" }, "Kind of crusher", box);
    }
    if (it.t === "select") {
      const s = el("select", { id: "sl_" + it.id, "data-src": it.id }); for (const [v, l] of it.options) s.append(el("option", { value: v, text: l }));
      s.value = $(it.id).value;
      s.addEventListener("change", () => { if (it.id === "palette" || it.id === "steel") touchedColours = true; setv(it.id, s.value); markPals(); });
      return el("label", { class: "field" }, it.label, s);
    }
    if (it.t === "seg" || it.t === "choice") {
      const now = $(it.id).value || segState[it.id];
      return el("div", { class: "field" }, it.label, pickButtons(it.t === "seg" ? "seg" : "choices", it.label, it.options, now, v => { segState[it.id] = v; setv(it.id, v); accent(); }));
    }
    if (it.t === "song") {
      const f = borrow("lyFile"), name = el("p", { class: "sl-hint", id: "slSong", text: songName });
      return el("div", { class: "field" }, "Your music (MP3, WAV, M4A)", f, name);
    }
    if (it.t === "timing") return tmPanel();
    if (it.t === "timeline") return SLMusic.timeline();
    if (it.t === "drops") return el("p", { class: "sl-hint", id: "slDropInfo", text: dropInfo() });
    if (it.t === "beat") {
      const go = borrow("lyBeatGo"); go.textContent = "Sync"; go.className = "sl-btn sl-b";
      const msg = borrow("lyBeatMsg"); msg.className = "sl-hint sl-b";
      if (!msg.dataset.en) { msg.dataset.en = 1; msg.textContent = "Enter the second where the beat drops. The lab picks the layer count so the last layer breaks exactly then."; }
      return el("div", { class: "field" }, "Beat drop timing (seconds)", el("div", { class: "line" }, borrow("lyBeat"), go), msg);
    }
    return null;
  }
  function dropInfo() {   // what music.js made of the song
    const p = SLMusic.plan; if (!p) return "";
    const f = s => { s = Math.round(s); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
    const out = p.drops.length ? `The ball escapes at ${p.drops.map(d => f(d.a - p.start)).join(", ")} of the video` : "The ball stays trapped until the last escape";
    const end = `, and its last escape breaks every layer from ${f(p.end - p.start)}.`;
    if (p.own) return `Your own timing. ${p.song ? `The video plays the song from ${f(p.start)}. ` : ""}${out}${end}`;
    if (!p.song) return `No song yet: a built-in test loop plays. ${out}${end}`;
    return (p.songDrops.length ? "The last escape is on the strongest drop of your song. " : "No clear drop found in your song. ") + `The video plays it from ${f(p.start)}. ${out}${end}`;
  }
  function linePreviews() { const P = getParams(); tune.querySelectorAll(".lines canvas").forEach(cv => SLArena.stylePreview(cv, cv.dataset.style, P.ringColor, P.rGlow || "#ffffff")); }
  let songName = "No song yet: a built-in test loop plays.";
  $("lyFile").addEventListener("change", e => {
    const f = e.target.files[0]; songName = f ? "Song: " + f.name : "No song yet: a built-in test loop plays.";
    const n = $("slSong"); if (n) n.textContent = songName;
  });
  for (const id of ["ringColor", "bgColor", "monoColor", "rGlow"]) $(id).addEventListener("input", e => { if (e.isTrusted) { touchedColours = true; markPals(); accent(); linePreviews(); ballPreviews(); } });
  function show(k) { curCat = k; build(); }
  function build() {
    giveBack(); locksShown = !paid();
    const cats = VARIANTS[cur].cats, i = Math.max(0, cats.findIndex(c => c.k === curCat)), c = cats[i]; curCat = c.k;
    nav.textContent = "";
    for (const x of cats) {
      const b = el("button", { type: "button", "aria-pressed": x === c });
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[x.k] + "</svg>"; b.append(el("span", { text: x.name }));
      b.addEventListener("click", () => { if (x.k !== curCat) show(x.k); });
      nav.append(b);
    }
    const on = nav.querySelector("[aria-pressed=true]"); if (on && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2 });
    $("slCatTitle").textContent = c.name; $("slCatHint").textContent = c.hint;
    const main = el("div", { class: "g" }), more = el("div", { class: "g" });
    for (const it of c.items) { const n = item(it); if (n) (it.adv ? more : main).append(n); }
    tune.append(main);
    if (more.children.length) {
      const d = el("details", { class: "more" }, el("summary", { text: "More settings" }), more); d.open = !!moreOpen[c.k];
      d.addEventListener("toggle", () => { moreOpen[c.k] = d.open; }); tune.append(d);
    }
    const next = cats[i + 1];
    if (next) { const b = el("button", { type: "button", class: "sl-btn wide next", text: "Next: " + next.name }); b.addEventListener("click", () => show(next.k)); tune.append(b); }
    else tune.append(el("p", { class: "sl-hint done", text: "All set. Press Play to watch it, then export." }));
    if (c.k !== "theme") tune.append(myDefaultsRow());
    if (c.items.some(it => it.t === "styles")) {   // the 15 previews of the Text panel: drawn just after the panel is on screen, so that the tap answers at once
      requestAnimationFrame(() => setTimeout(() => { needFonts([...TEXT_STYLES.map(s => s.font(72)), ...Object.values(TEXT_FONTS).map(f => f.font(72))]); renderTextStyles(); }, 0));
    }
    accent(); tune.scrollTop = 0;
  }
  /* ------------------------------------------------------------ « my defaults »: everyone (the owner too) can keep their own
     starting settings for each kind of video, in this browser. Choosing that kind of video again starts from them instead of
     the Studio's. Kept: every setting of the panel (with the texts and the colours), the arena's look and size, the kind of
     balls and the sounds (not a sound file of one's own, which cannot be kept). */
  const MKEY = "sl-my-defaults", COLOUR_KEYS = ["bgColor", "ringColor", "palette", "steel", "rGlow", "monoColor"];
  const myDefaults = () => { try { return JSON.parse(get(MKEY, "{}")) || {}; } catch { return {}; } };
  function snapshot() {
    const P = getParams(), set = {};
    for (const k in P) {
      const e = $(k); if (!e || !/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) || e.type === "file") continue;
      set[k] = e.type === "checkbox" ? e.checked : e.value;
    }
    set.endMode = $("endMode").value; delete set.slSize;
    const snd = {}; for (const k of ["pop", "burst"]) if (sounds[k] !== "own") snd[k] = sounds[k];
    return { set, arena: { style: SLArena.state.style, size: SLArena.state.size }, ball: ballType, sounds: snd };
  }
  function applyMine(m, texts, keepColours) {
    const set = { ...m.set, ...(texts || {}) };
    if (keepColours) for (const k of COLOUR_KEYS) delete set[k];
    applySettings(set);
    for (const k in set) if (/^(sp|bf)[A-Z]/.test(k) && $(k)) { $(k).dispatchEvent(new Event("input", { bubbles: true })); $(k).dispatchEvent(new Event("change", { bubbles: true })); }   // Spiral too
    for (const k in set) if (/^bn/.test(k) && $(k)) $(k).dispatchEvent(new Event(k === "bnStrings" || k === "bnCount" || k === "bnScale" ? "change" : "input", { bubbles: true }));   // Bounce keeps its own settings
    if (m.arena) { SLArena.set("style", m.arena.style); if (m.arena.size) setv("slSize", m.arena.size); }
    if (m.ball && BALL_TYPES.some(b => b[0] === m.ball) && m.ball !== ballType) setBallType(m.ball);
    for (const k in m.sounds || {}) if ((k === "pop" ? POP_SOUNDS : BURST_SOUNDS).some(x => x[0] === m.sounds[k]) && sounds[k] !== m.sounds[k]) useSound(k, m.sounds[k], false);
  }
  function myDefaultsRow() {   // at the bottom of every panel
    const name = VARIANTS[cur].name, has = !!myDefaults()[cur], msg = el("p", { class: "sl-hint", role: "status" });
    const save = el("button", { type: "button", class: "sl-btn", text: has ? "Update my defaults" : "Save as my defaults" });
    save.addEventListener("click", () => {
      const all = myDefaults(); all[cur] = snapshot(); put(MKEY, JSON.stringify(all));
      save.textContent = "Update my defaults"; back.hidden = false;
      msg.textContent = "Saved. Every new " + name + " video will start from these settings.";
    });
    const back = el("button", { type: "button", class: "sl-btn next", text: "Back to the Studio's defaults" }); back.hidden = !has;
    back.addEventListener("click", () => {
      if (busy) return;
      const all = myDefaults(); delete all[cur]; put(MKEY, JSON.stringify(all));
      // the Studio's own settings for this kind of video (the texts typed are kept): its colours, the round neon arena at
      // full size, the classic balls and the classic sounds
      touchedColours = false; SLArena.set("style", "neon"); setv("slSize", 100);
      if (ballType !== "balls") setBallType("balls");
      for (const k of ["pop", "burst"]) if (sounds[k] !== "classic") useSound(k, "classic", false);
      choose(cur, true);
    });
    return el("div", { class: "sl-mine" }, el("b", { text: "My defaults for " + name }),
      el("span", { class: "sl-hint", text: has ? "This kind of video starts from your own settings." : "Keep these settings: this kind of video will always start from them." }),
      el("div", { class: "line" }, save, back), msg);
  }
  function choose(key, fresh) {
    const v = VARIANTS[key], family = booted && VARIANTS[cur].tool === "crush" && v.tool === "crush"; cur = key; put(VKEY, key);
    setErr(blocker());
    SLBounce.enable(v.tool === "bounce"); SLSpiral.enable(v.tool === "spiral"); SLBite.enable(v.tool === "bite");
    setTool(v.tool === "layers" ? "layers" : "crush");
    if (fresh) {
      // texts typed by the user are kept from one theme to the other; so are the colours, between two crushers
      const texts = booted ? { textTop: $("textTop").value, textBot: $("textBot").value } : { textTop: "", textBot: "" };
      applySettings({ ...texts, ...v.defaults });
      if (v.tool === "bounce") SLBounce.reset();
      if (v.tool === "spiral") SLSpiral.reset();
      if (v.tool === "bite") SLBite.reset();
      if (!(family && touchedColours)) { touchedColours = false; if (v.preset != null) document.querySelectorAll("#presets button")[v.preset].click(); }
      if (v.lyPreset) { setv("lyPreset", v.lyPreset); segState.lyPreset = v.lyPreset; }
      const mine = myDefaults()[key];   // the person's own defaults for this kind of video
      if (mine) { applyMine(mine, booted ? texts : null, family && touchedColours); if (mine.set.lyPreset) segState.lyPreset = mine.set.lyPreset; }
    } else if (v.tool === "layers" && get("sl-music-v3", "") !== "1") applySettings({ ...v.defaults });   // settings saved by an earlier Music: the new look (2026-12-04)
    if (v.tool === "layers") put("sl-music-v3", "1");
    booted = true;
    tmPrepare();
    showMechPanels(); onParamsChanged("seed");
    build(); fontsInUse();
  }

  /* ------------------------------------------------------------ Timing (crushers): the last step. The person picks how long
     the video lasts (20–40, 40–60 or 60–70 s), how fast the crusher goes (Normal, Fast, Turbo: the speed it starts at; it
     then speeds up to twice that, over the whole video) and when the first ball pops (early, middle, late: a share of the
     length). The Studio works out the rest:
       · the crusher's speed (never below the chosen one) and, if that is not enough for a long video, fewer new balls per
         pop (the ring fills more slowly), from a simple model of how long the ring takes to fill;
       · the plan of the first pop (smooth.js, by the worker), aimed at the chosen part of the video. The engine counts that
         moment in its own clock, which runs faster than the video when the crusher is sped up: it is converted here;
       · then the whole video is played once, unseen, to check it. If it is too long or too short, the model learns from it
         and tries again (three times at most), and the closest one is kept.
     It is worked out only here, when the panel is open, at « Shuffle » and before an export: while the other settings change,
     the preview plays without a planned first pop (instant), and the Timing is worked out again when it is needed. */
  const TM_BANDS = [["short", "20–40 s", 20, 40], ["mid", "40–60 s", 40, 60], ["long", "60–70 s", 60, 70]];
  const TM_ZONES = [["early", "Early", 0.15, 0.3], ["mid", "Middle", 0.35, 0.5], ["late", "Late", 0.55, 0.7]];
  const TM_PACES = [["normal", "Normal", 1], ["fast", "Fast", 1.4], ["turbo", "Turbo", 2]];
  const TM_PACE0 = { paddles: "fast", horseshoes: "fast", jaws: "fast", wiper: "normal", arms: "fast", hooks: "fast" };   // horseshoes and paddles look dull when slow; the wiper less so
  const TM_F5 = { paddles: 28, horseshoes: 25, jaws: 28, wiper: 22, arms: 18, hooks: 28 };   // seconds of the engine's clock to fill the ring after the first pop, 5 new balls per pop (measured)
  const TM_FIELDS = ["spd0", "spd1", "spdRamp", "spdCurve", "firstMin", "firstWin", "perPop", "maxDur", "fMaxDur"];   // what the Timing sets
  const TM_SPD_MAX = 2.5;   // the end speed (twice the start) stays within the engine's 5
  const tm = (() => { try { return JSON.parse(get("sl-timing", "null")) || {}; } catch { return {}; } })();
  if (!TM_BANDS.some(b => b[0] === tm.band)) tm.band = "short";
  if (!TM_ZONES.some(z => z[0] === tm.zone)) tm.zone = "mid";
  tm.pace = tm.pace || {};
  const tmLearn = new Map();   // per set of settings: what the checks taught (how much slower or faster the ring fills than the model says)
  let tmHealed = -1e9, tmWin = 0, tmTok = 0, tmBusy = false, tmApplying = false, tmMsg = "";
  tm.cut = Math.max(0, Math.min(10, Math.round((+tm.cut || 0) * 10) / 10));   // seconds taken off the end of the export (0 to 10)
  const tmSave = () => put("sl-timing", JSON.stringify({ band: tm.band, zone: tm.zone, pace: tm.pace, res: tm.res || null, cut: tm.cut }));
  const tmOn = () => VARIANTS[cur].tool === "crush";
  const tmBand = () => TM_BANDS.find(b => b[0] === tm.band), tmZone = () => TM_ZONES.find(z => z[0] === tm.zone);
  const tmPaceKey = () => TM_PACES.some(p => p[0] === tm.pace[cur]) ? tm.pace[cur] : TM_PACE0[cur] || "fast";
  const tmPace = () => TM_PACES.find(p => p[0] === tmPaceKey());
  const tmChoice = () => [cur, tm.band, tm.zone, tmPaceKey()].join("|");
  // the plan's window, which the engine reads from the settings (getParams has no control for it)
  { const base = window.getParams; window.getParams = function () { const P = base.apply(this, arguments); if (tmWin > 0 && P && !P.layers) P.firstWin = tmWin; return P; }; }
  $("firstMin").max = "400";   // the engine's clock can be well past 60 s at the first pop of a long video
  // new balls per pop: the person's own choice (Balls panel) is the most the Timing may use
  const tmUserPP = P => tm.res && +P.perPop === tm.res.vals.perPop ? tm.res.userPP : +P.perPop;
  function tmBase(P) {   // the settings the Timing depends on (not the ones it sets, not the looks)
    const k = { ...P }; for (const f of TM_FIELDS) delete k[f];
    try { for (const v of VISUAL_ONLY) delete k[v]; } catch {}
    k.userPP = tmUserPP(P); return JSON.stringify(k);
  }
  const tmValid = () => !!(tm.res && tm.res.choice === tmChoice() && tm.res.base === tmBase(getParams()) && +$("firstMin").value === tm.res.vals.firstMin);
  // the engine's clock against the video's: the crusher goes from s0 to 2·s0 over T seconds (curve « late »: u²)
  const tmH = (v, T) => v <= T ? v + v * v * v / (3 * T * T) : T * 4 / 3 + 2 * (v - T);   // clock / s0 at video second v
  function tmInvH(y, T) { let a = 0, b = 600; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (tmH(m, T) < y) a = m; else b = m; } return (a + b) / 2; }
  const tmTail = (P, learnt) => learnt != null ? learnt : P.pressure ? +P.satDur || 1 : P.explode ? 3 : 4;   // from « full » to the end of the video
  function tmPick(P, band, zone, floor, userPP, learnt) {   // speed and new balls per pop, from the model
    const T = (band[2] + band[3]) / 2, popV = (zone[2] + zone[3]) / 2 * T, tail = tmTail(P, learnt.tail), F5 = (TM_F5[cur] || 25) * (learnt.k || 1);
    let best = null;
    for (let pp = Math.max(2, userPP); pp >= 2; pp--) {
      const Fs = F5 * 4 / (pp - 1), need = Fs / Math.max(1, tmH(T - tail, T) - tmH(popV, T));
      const s0 = Math.min(TM_SPD_MAX, Math.max(floor, Math.round(need * 20) / 20)), end = tmInvH(tmH(popV, T) + Fs / s0, T) + tail;
      const c = { pp, s0, end, err: Math.abs(end - T) };
      if (!best || c.err < best.err - 0.5) best = c;   // the person's number of balls, unless fewer get clearly closer
    }
    return { ...best, T, popV, fits: best.end >= band[2] + 1 && best.end <= band[3] - 1 };
  }
  // while the Timing is worked out it writes its tries into the engine's controls: what they held before, put back if it stops halfway
  let tmOrig = null;
  function tmPutBack(except) { if (!tmOrig) return; const o = { ...tmOrig }; delete o[except]; tmApplying = true; applySettings(o); tmApplying = false; tmOrig = null; }
  function tmUnapply() {   // the settings changed: no planned first pop until the Timing is worked out again (the speed stays)
    tmWin = 0;
    if (+$("firstMin").value !== 0) { tmApplying = true; applySettings({ firstMin: 0 }); tmApplying = false; }
  }
  function tmPrepare() {   // a crusher was just chosen: its Timing if still right, else its speed without the plan
    if (!tmOn()) { tmWin = 0; return; }
    if (tm.res && tm.res.choice === tmChoice()) {
      tmApplying = true; applySettings({ ...tm.res.vals, seed: tm.res.seed }); tmApplying = false; tmWin = tm.res.win;
      if (tm.res.base === tmBase(getParams())) return;
    }
    const T = (tmBand()[2] + tmBand()[3]) / 2, f = tmPace()[2];
    tmWin = 0; tmApplying = true; applySettings({ firstMin: 0, spd0: f, spd1: Math.min(5, 2 * f), spdRamp: Math.round(T), spdCurve: "late" }); tmApplying = false;
  }
  { const base = window.onParamsChanged;   // a setting changed: the Timing is no longer right
    window.onParamsChanged = function (k) {
      if (!tmApplying && tmOn() && !(VISUAL_ONLY.has(k)) && tm.res && tm.res.base !== tmBase(getParams())) {
        tmTok++; tmBusy = false; tmPutBack(k); tmUnapply(); tmMsg = "";
        if (curCat === "timing") setTimeout(() => tmCompute(), 0); else tmPaint();
      }
      return base.apply(this, arguments);
    };
  }
  function tmPaint() {   // the Timing panel, if it is on screen
    const box = $("slTiming"); if (!box) return;
    const P = getParams(), learnt = tmLearn.get(tmBase(P)) || {}, T = (tmBand()[2] + tmBand()[3]) / 2;
    for (const b of box.querySelectorAll("button[data-tm]")) {
      const [kind, v] = b.dataset.tm.split(":"), on = (kind === "band" ? tm.band : kind === "zone" ? tm.zone : tmPaceKey()) === v;
      const band = kind === "band" ? TM_BANDS.find(x => x[0] === v) : tmBand(), zone = kind === "zone" ? TM_ZONES.find(x => x[0] === v) : tmZone(), pace = kind === "pace" ? TM_PACES.find(x => x[0] === v) : tmPace();
      const ok = on || tmPick(P, band, zone, pace[2], tmUserPP(P), learnt).fits;
      b.setAttribute("aria-pressed", on); b.disabled = !ok;
      b.title = ok ? "" : "Not possible with the other choices: " + (kind === "band" ? "try another speed or first pop" : kind === "pace" ? "too fast for this length" : "try another length or speed");
      if (kind === "zone") b.querySelector("small").textContent = Math.round(zone[2] * T) + "–" + Math.round(zone[3] * T) + " s";
    }
    const st = $("slTmStatus");
    if (tmBusy) { st.textContent = tmMsg || "Working out the timing…"; st.classList.add("busy"); return; }
    st.classList.remove("busy");
    if (!tmValid() && performance.now() - tmHealed > 3000) { tmHealed = performance.now(); setTimeout(tmCompute, 0); }   // on screen and not right: worked out again
    st.textContent = tmValid() ? tmMsg || tmResultText() : "Your settings changed: the timing will be worked out again before the export.";
  }
  function tmResultText() {
    const r = tm.res; if (!r) return "";
    let t = "Ready: a " + Math.round(r.end) + " s video, the first ball pops at " + Math.round(r.pop) + " s.";
    if (!r.endOk) t = "This is the closest we could get: a " + Math.round(r.end) + " s video, the first ball pops at " + Math.round(r.pop) + " s. For a " + tmBand()[1] + " video, try another speed or another first pop.";
    else if (!r.popOk) t += " The first pop could not be put exactly in the chosen part: try Shuffle.";
    if (r.vals.perPop < r.userPP) t += " To last long enough, each pop makes " + r.vals.perPop + " new balls instead of " + r.userPP + ".";
    return t;
  }
  async function tmCompute() {   // true when the Timing is right (or not needed)
    if (!tmOn()) return true;
    if (tmValid()) { tmPaint(); return true; }
    const tok = ++tmTok; tmBusy = true; tmMsg = "Working out the timing…"; tmPutBack(); tmPaint();
    const band = tmBand(), zone = tmZone(), floor = tmPace()[2], choice = tmChoice();
    const P0 = getParams(), base0 = tmBase(P0), userPP = tmUserPP(P0), learnt = { ...(tmLearn.get(base0) || {}) };
    const steady = !P0.pressure && !P0.explode;
    let best = null, seed = P0.seed;
    tmOrig = {}; for (const f of ["spd0", "spd1", "spdRamp", "spdCurve", "perPop", "firstMin", "maxDur", "seed"]) tmOrig[f] = $(f).value;
    const lost = () => tok !== tmTok;
    try {
      for (let it = 0; it < 3; it++) {
        const c = tmPick(P0, band, zone, floor, userPP, learnt), T = c.T, s0 = c.s0;
        const xs = s0 * tmH(zone[2] * T, T) + 0.3, xe = s0 * tmH(zone[3] * T, T) - 0.3, x = Math.ceil(xs * 2) / 2;
        const vals = { spd0: s0, spd1: Math.min(5, Math.round(2 * s0 * 20) / 20), spdRamp: Math.round(T), spdCurve: "late", perPop: c.pp, firstMin: x, maxDur: steady ? Math.round(T) : +P0.maxDur };
        let win = Math.max(3, Math.round((xe - x) * 100) / 100), P = null, plan = null;
        // the plan of the first pop; a crusher that catches now and then (the paddles) may miss: shifted once, then another run
        for (const [dx, ds] of [[0, 0], [1, 0], [0, 1]]) {
          tmApplying = true; applySettings({ ...vals, firstMin: x + dx, seed: seed + ds }); tmApplying = false; tmWin = Math.max(3, win - dx);
          P = getParams(); plan = await SLSmooth.plan(P); if (lost()) return false;
          if (plan && plan.ok) { vals.firstMin = x + dx; win = tmWin; seed += ds; break; }
        }
        tmMsg = "Checking the video…" + (it ? " (try " + (it + 1) + ")" : ""); tmPaint();
        const r = await SLSmooth.full(P); if (lost()) return false;
        const pop = r.popVT, popOk = pop != null && pop >= zone[2] * T - 0.75 && pop <= zone[3] * T + 0.75, endOk = r.end >= band[2] && r.end <= band[3];
        const off = endOk ? 0 : r.end < band[2] ? band[2] - r.end : r.end - band[3], score = off + (popOk ? 0 : 6);
        if (!best || score < best.score) best = { score, vals: { ...vals }, win, seed: P.seed, end: r.end, pop: pop ?? 0, popOk, endOk };
        if (endOk && popOk) break;
        if (steady || r.capVT == null || pop == null) break;   // nothing to learn from
        const FsM = s0 * (tmH(r.capVT, T) - tmH(pop, T));   // what the ring really took, in the engine's clock
        learnt.k = Math.max(0.3, Math.min(4, FsM / ((TM_F5[cur] || 25) * 4 / (c.pp - 1))));
        learnt.tail = Math.max(0, r.end - r.capVT);
        tmLearn.set(base0, { ...learnt });
      }
    } finally { tmApplying = false; }
    if (lost()) return false;
    tmOrig = null; tmApplying = true; applySettings({ ...best.vals, seed: best.seed }); tmApplying = false; tmWin = best.win;
    tm.res = { choice, base: "", vals: best.vals, win: best.win, seed: best.seed, end: best.end, pop: best.pop, popOk: best.popOk, endOk: best.endOk, userPP };
    tm.res.base = tmBase(getParams());   // after tm.res: the person's number of balls is read through it
    tmSave(); tmBusy = false; tmMsg = "";
    onParamsChanged("seed");   // the preview, with its plan (already found) and its length (already measured)
    tmPaint(); track("timing", choice + " → " + Math.round(best.end) + " s");
    return true;
  }
  function tmPanel() {
    const btn = (kind, v, title, sub) => { const b = el("button", { type: "button", "data-tm": kind + ":" + v, "aria-pressed": "false" }, sub != null ? el("b", { text: title }) : title, sub != null ? el("small", { text: sub }) : null); b.addEventListener("click", () => tmPick2(kind, v)); if (kind === "band" && v !== "short" && locked()) b.classList.add("pro"); return b; };
    const seg = (kind, label, list, cls) => el("div", { class: "field" }, label, el("div", { class: cls, role: "group", "aria-label": label }, ...list));
    const box = el("div", { id: "slTiming", class: "tm" },
      seg("band", "Video length", TM_BANDS.map(b => btn("band", b[0], b[1])), "seg"),
      el("p", { class: "sl-hint", text: "60–70 s: over 1 minute, the length TikTok's Creator Rewards counts." }),
      seg("pace", "Crusher speed", TM_PACES.map(p => btn("pace", p[0], p[1])), "seg"),
      el("p", { class: "sl-hint", text: "The crusher starts at this speed and keeps speeding up until the end, to about twice as fast." }),
      seg("zone", "First pop", TM_ZONES.map(z => btn("zone", z[0], z[1], "")), "seg three"),
      el("p", { class: "sl-hint tm-status", id: "slTmStatus", role: "status" }),
      cutField());
    setTimeout(() => { tmHealed = performance.now(); tmPaint(); cutPaint(); tmCompute(); }, 0);
    return box;
  }
  /* the export can stop up to 10 s before the natural end of the video (e.g. 63.2 s instead of 65 s).
     Kept as « seconds taken off », so a new video keeps the same cut; the preview pauses where the export will stop. */
  const CUT_MAX = 10, CUT_MIN_LEN = 5;
  const cutOf = end => end ? Math.max(0, Math.min(tm.cut, CUT_MAX, Math.round((end - CUT_MIN_LEN) * 10) / 10)) : 0;
  const cutAt = () => tmOn() && knownEnd && cutOf(knownEnd) > 0 ? Math.round((knownEnd - cutOf(knownEnd)) * 10) / 10 : 0;
  const fmtS = v => v.toFixed(1) + " s";
  function cutSet(len) {   // len: the export's length, in seconds
    if (!knownEnd) return;
    tm.cut = Math.max(0, Math.min(CUT_MAX, Math.round((knownEnd - len) * 10) / 10)); tmSave(); cutPaint();
  }
  function cutPaint() {
    const box = $("slCut"); if (!box) return;
    const end = knownEnd, r = box.querySelector("input"), c = cutOf(end), lo = end ? Math.max(CUT_MIN_LEN, end - CUT_MAX) : 0;
    for (const b of box.querySelectorAll("button")) b.disabled = !end;
    r.disabled = !end;
    if (!end) { box.querySelector("b").textContent = "…"; box.querySelector("small").textContent = "Measuring the video…"; return; }
    r.min = (Math.round(lo * 10) / 10).toFixed(1); r.max = end.toFixed(1);
    if (document.activeElement !== r) r.value = (end - c).toFixed(1);
    box.querySelector("b").textContent = fmtS(end - c);
    box.querySelector("small").textContent = c > 0 ? "Full video " + fmtS(end) + " · the last " + fmtS(c) + " are cut. The preview pauses there." : "The whole video (" + fmtS(end) + ").";
    box.querySelector("[data-cut='-']").disabled = end - c <= lo + 0.05;
    box.querySelector("[data-cut='+']").disabled = c <= 0;
  }
  function cutField() {
    const r = el("input", { type: "range", step: "0.1", "aria-label": "Export length" });
    r.addEventListener("input", () => cutSet(+r.value));
    const step = d => { if (knownEnd) cutSet(knownEnd - cutOf(knownEnd) + d); };
    const nb = (sign, label) => { const b = el("button", { type: "button", class: "sl-btn", "data-cut": sign, "aria-label": label, text: sign === "-" ? "−0.1" : "+0.1" }); b.addEventListener("click", () => step(sign === "-" ? -0.1 : 0.1)); return b; };
    const end = el("button", { type: "button", class: "sl-btn", text: "Watch the end" });
    end.addEventListener("click", async () => {   // the last seconds before the cut, to place it by eye
      const at = cutAt() || knownEnd; if (!at) return;
      if (playing) $("btnPlay").click();
      try { await seek(Math.max(0, at - 4)); } catch {}
      cutLast = sim.vt; if (!playing) $("btnPlay").click();
    });
    return el("div", { class: "field" }, "Export length",
      el("div", { id: "slCut", class: "tm-cut" },
        el("div", { class: "tm-cut-val" }, el("b", { text: "…" }), el("small", { text: "" })),
        el("div", { class: "tm-cut-row" }, nb("-", "0.1 s shorter"), r, nb("+", "0.1 s longer")),
        end));
  }
  // the preview pauses when it goes past the cut (going on with Play shows what is left out)
  let cutLast = 0;
  (function cutWatch() {
    const at = playing ? cutAt() : 0;
    if (at && sim && cutLast < at - 1e-6 && sim.vt >= at - 1e-6) $("btnPlay").click();
    cutLast = sim ? sim.vt : 0;
    requestAnimationFrame(cutWatch);
  })();
  function tmPick2(kind, v) {
    if (busy) return;
    if (kind === "band") tm.band = v; else if (kind === "zone") tm.zone = v; else tm.pace[cur] = v;
    tmSave(); tmMsg = ""; tmTok++; tmBusy = false; tmHealed = performance.now(); tmPaint(); tmCompute();
  }

  /* ------------------------------------------------------------ free and Pro (the rules are at the top: FREE_KINDS and so on)
     The check runs in the page: like the watermark, a determined person can get around it (A_FAIRE_A_LA_MAIN.md, part 9). */
  const freePal = P => PRESETS.slice(0, FREE_PALS).some(p => P.bgColor === p.bg && P.ringColor === p.ring && P.palette === p.pal);
  function proUses() {   // the Pro options this video uses ([] = the free plan can export it)
    const P = getParams(), th = themeOf(cur), out = [];
    if (!FREE_KINDS.includes(cur)) out.push(th.k === "crusher" ? "The " + VARIANTS[cur].name + " crusher" : "The " + th.name + " theme");
    else {
      if (!freePal(P)) out.push("These colours (the free plan has " + FREE_PALS + " palettes)");
      const len = cutAt() || knownEnd || 0;
      if (tm.band !== "short" || len > FREE_MAX_S + 0.05) out.push("A video longer than " + FREE_MAX_S + " s");
    }
    if (((P.textTop || "").trim() || (P.textBot || "").trim()) && !FREE_STYLES.includes(P.textStyle)) {
      const st = TEXT_STYLES.find(x => x.id === P.textStyle); out.push("The " + (st ? st.name : "chosen") + " text style");
    }
    if (handleText) out.push("Your own @name instead of our watermark");
    if (!FREE_BG && BGFX.mode !== "none" && VARIANTS[cur].tool === "crush") out.push("An animated background");
    return out;
  }
  function makeFree() {   // "Make it a free video instead": back to what the free plan exports, keeping everything else
    if (busy) return;
    if (!FREE_KINDS.includes(cur)) choose(FREE_KINDS[0], true);
    if (!freePal(getParams())) { touchedColours = false; const b = document.querySelectorAll("#presets button")[VARIANTS[cur].preset || 0]; if (b) b.click(); }
    if (tm.band !== "short") tmPick2("band", "short");
    if (!FREE_STYLES.includes(getParams().textStyle)) { $("textStyle").value = FREE_STYLES[0]; onParamsChanged("textStyle"); }
    if (handleText) { handleText = ""; put(HKEY, ""); }
    if (!FREE_BG && BGFX.mode !== "none") { BGFX.mode = "none"; bgSave(); }
    accent(); build(); planHint(); if (!playing) renderer.draw(sim);
    track("make_free");
  }
  let hintWas = "";
  function planHint() {   // the line under the export button, and the word on the button
    if (thanking) return;
    let t, label = "Export video";
    if (paid()) t = handleText ? "Your @name on the video, no watermark." : "No watermark on your videos.";
    else if (!FREE_EXPORT) t = "Try everything for free. Exporting needs lifetime access: " + PRICE + " once, no subscription.";   // the countdown is in the header pill
    else {
      const u = proUses();
      if (u.length) { label = "Export with Pro"; t = "Pro in this video: " + u.join(" · ") + ". Watch it here as much as you like; exporting it needs Pro."; }
      else t = "Free plan: this video can be exported, with a small “Satisfying Laboratory” watermark.";
    }
    if (t !== hintWas) { hintWas = t; $("slWm").innerHTML = t; $("slExport").textContent = label; }
  }

  /* ------------------------------------------------------------ preview */
  const screen = document.querySelector(".screen");
  $("slPlay").addEventListener("click", () => $("btnPlay").click());
  screen.addEventListener("click", () => $("btnPlay").click());
  $("slRestart").addEventListener("click", () => $("btnRestart").click());
  $("slMute").addEventListener("click", () => $("btnMute").click());
  $("slShuffle").addEventListener("click", () => { if (busy) return; $("btnRandSeed").click(); if (tmOn() && tm.res) tmCompute(); });

  /* "Surprise me": another kind of video, with colours and a ready-made text drawn at random. It goes through the same
     functions as the buttons of the panel. A text typed by the person is kept: only an empty or ready-made text is replaced. */
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const readyText = (top, bot) => (!top && !bot) || Object.values(TEXT_IDEAS).some(l => l.some(([a, b]) => a === top && b === bot));
  let surprising = false;
  $("slSurprise").addEventListener("click", () => {
    if (busy || surprising) return;
    surprising = true;
    // the tap shows first (the button goes down), the work comes in the next turn: the page never feels stuck
    setTimeout(() => {
      try {
        let key = cur;
        for (let i = 0; i < 20 && key === cur; i++) key = pick(pick(THEMES).variants);   // a theme first, so that each theme has the same chance
        if (readyText($("textTop").value, $("textBot").value)) {   // written before the switch: choose() carries the texts over, in one go
          const [top, bot] = drawIdeas(themeOf(key).k, 1)[0] || ["", ""]; $("textTop").value = top; $("textBot").value = bot;
        }
        bgNext(); choose(key, true);
        if (VARIANTS[key].tool === "layers") applyLayerTheme(pick(layerThemes()));
        else { const all = document.querySelectorAll("#presets button"); if (all.length) { touchedColours = true; pick([...all]).click(); } }
        accent(); build();   // the panel shows the new colours and the new text
        track("surprise", key);
      } finally { surprising = false; }
    }, 0);
  });

  /* keyboard, on a computer: Space plays or pauses, R starts again. Never while typing, during an export or in a box.
     Space on a button, a link or a tick box keeps its usual meaning (it presses it). */
  addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || busy || document.querySelector("dialog[open]")) return;
    const t = e.target, tag = (t && t.tagName) || "";
    if (t && (t.isContentEditable || tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && !/^(range|checkbox|radio|button|color|file)$/.test(t.type)))) return;
    if (e.code === "Space") {
      if (/^(BUTTON|A|SUMMARY)$/.test(tag) || (tag === "INPUT" && t.type !== "range")) return;
      e.preventDefault(); $("btnPlay").click();
    } else if (e.key === "r" || e.key === "R") $("btnRestart").click();
  });

  /* ------------------------------------------------------------ the preview is being prepared (smooth.js): a sign on the video,
     so that a wait reads as work in progress and not as a bug. Shown only if the wait lasts more than a blink. */
  const waitSign = el("div", { class: "sl-wait", hidden: true }, el("i"), el("span", { text: "Preparing…" }));
  screen.append(waitSign);
  let waitTimer = 0;
  SLSmooth.onBusy = on => {
    clearTimeout(waitTimer);
    if (on) waitTimer = setTimeout(() => { waitSign.hidden = false; screen.classList.add("waiting"); }, 120);
    else { waitSign.hidden = true; screen.classList.remove("waiting"); }
  };
  if (SLSmooth.busy) SLSmooth.onBusy(true);

  /* ------------------------------------------------------------ phones: the preview is small (about 155 × 276 points);
     the button in its corner shows it big over the whole screen. A tap on the video still plays and pauses it. */
  const ICON_BIG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const ICON_SMALL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const bigBtn = el("button", { type: "button", class: "sl-bigbtn", "aria-label": "See the preview big" });
  bigBtn.innerHTML = ICON_BIG; screen.append(bigBtn);
  const isBig = () => document.body.classList.contains("sl-bigview");
  function setBig(on) {
    document.body.classList.toggle("sl-bigview", on);
    bigBtn.innerHTML = on ? ICON_SMALL : ICON_BIG; bigBtn.setAttribute("aria-label", on ? "Back to the settings" : "See the preview big");
    if (!playing) renderer.draw(sim);
  }
  bigBtn.addEventListener("click", e => { e.stopPropagation(); setBig(!isBig()); });
  addEventListener("keydown", e => { if (e.key === "Escape" && isBig()) setBig(false); });

  /* ------------------------------------------------------------ a device too slow for the settings: a warning and a tip
     (smooth.js notices it and calls onSlow: true when the preview cannot keep up, false once it can again) */
  let lagHidden = false;
  const showLag = slow => {
    const size = $("ballR"), room = VARIANTS[cur].tool === "crush" && +size.value < +size.max;
    if (!slow) lagHidden = false;
    $("slLag").hidden = !slow || lagHidden;
    $("slLagFix").hidden = !room;
    $("slLagText").textContent = "It cannot play this video in real time, so the preview slows down or stutters. Your exported video is not affected: it will be smooth. "
      + (room ? "Tip: bigger balls mean fewer balls, and a lighter preview." : "Tip: close the other tabs and apps.");
  };
  SLSmooth.onSlow = showLag;
  $("slLagClose").addEventListener("click", () => { lagHidden = true; $("slLag").hidden = true; });
  $("slLagFix").addEventListener("click", () => {   // two sizes up: about a third fewer balls
    const size = $("ballR"); size.value = Math.min(+size.max, +size.value + 2); size.dispatchEvent(new Event("input", { bubbles: true }));
    $("slLag").hidden = true;   // it comes back by itself if the video is still too heavy
  });
  let played = false, ticks = 0, watched = 0, nudged = false, lastTick = performance.now();
  /* After about 10 s of watching (free accounts, once per visit): a word on the preview to export this very video. */
  const nudge = el("div", { class: "sl-nudge", id: "slNudge", hidden: "" },
    el("button", { type: "button", class: "nx", "aria-label": "Hide", text: "×" }),
    el("p", null, el("b", { text: "Like it? " }), "Export this exact video in HD, with no watermark, and post it today. Our own videos: 45M+ views in 7 days."),
    el("button", { type: "button", class: "sl-btn gold", id: "slNudgeGo", text: "Export it · lifetime " + PRICE }));
  screen.append(nudge);
  for (const e of ["click", "pointerdown"]) nudge.addEventListener(e, ev => ev.stopPropagation());   // a tap here never pauses the preview
  nudge.querySelector(".nx").addEventListener("click", () => { nudge.hidden = true; track("nudge_hide"); });
  $("slNudgeGo").addEventListener("click", () => { nudge.hidden = true; track("nudge_go"); $("slExport").click(); });
  try { nudged = sessionStorage.getItem("sl-nudged") === "1"; } catch {}
  setInterval(() => {
    if (++ticks % 3 === 0 && booted) planHint();   // the settings change all the time: the line follows, without weighing on the page
    if (playing && !played) { played = true; track("first_play"); }
    const nowT = performance.now(), dt = Math.min(1, (nowT - lastTick) / 1000); lastTick = nowT;   // real time, even if this timer is slowed down
    if (playing && !nudged && !paid() && !FREE_EXPORT && (watched += dt) >= 10) {
      nudged = true;
      // on a phone the preview is too small for it: it goes just above the export button instead
      if (matchMedia("(max-width:700px)").matches) { nudge.classList.add("in-foot"); document.querySelector(".sl-go").before(nudge); }
      nudge.hidden = false; track("nudge_show"); try { sessionStorage.setItem("sl-nudged", "1"); } catch {}
    }
    $("slPlay").textContent = playing ? "Pause" : "Play";
    $("slMute").textContent = muted ? "Sound off" : "Sound on";
    screen.classList.toggle("idle", !playing && !busy);
    { const d = $("slDropInfo"), s = dropInfo(); if (d && d.textContent !== s) d.textContent = s; }
    { const at = cutAt(); $("slLen").textContent = at ? fmtS(at) : knownEnd ? Math.round(knownEnd) + " s" : ""; }
    { const e = cutAt() || knownEnd || 0; if (BGFX.end !== e) { BGFX.end = e; if (!playing && BGFX.mode !== "none" && sim) renderer.draw(sim); } }   // the mini-game of the background paces itself on the length of the video
    cutPaint(); $("slLen").classList.toggle("busy", !knownEnd);   // a small spinner while the length is computed
    if (busy) { $("slBar").style.width = $("expBar").style.width || "0%"; $("slStatus").textContent = $("expStatus").textContent; }
  }, 200);

  /* ------------------------------------------------------------ export: 10 credits, taken only when the file is ready */
  let busy = false, lastUrl = null;
  const canExport = "VideoEncoder" in window && "AudioEncoder" in window;
  const blocker = () => NOSB ? NOSB_MSG : "";   // what stops every export on this page (shown under the export button)
  function setErr(msg) { $("slErr").hidden = !msg; $("slErr").textContent = msg || ""; }
  setErr(blocker()); $("slExport").disabled = NOSB;

  /* ------------------------------------------------------------ this browser, told at once (before any setting is made):
     the browsers inside TikTok, Instagram, Facebook... (recognised by their signature) cannot save a file and do not
     share the sign-in with Safari or Chrome; some browsers cannot make video at all; some make the sound in Opus,
     which iPhones and TikTok often cannot play (no AAC encoder: Firefox, Chrome on Linux). */
  const UA = (TEST && new URLSearchParams(location.search).get("ua")) || navigator.userAgent || "";   // ?local=1&ua=... tries another browser's signature (this computer only)
  const INAPP = inAppName(UA);
  const IOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  const AAC = { codec: "mp4a.40.2", sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 };   // what the engine asks for
  const aacSupported = async () => { try { return !!(await AudioEncoder.isConfigSupported(AAC)).supported; } catch { return false; } };
  let aacOk = true, noticeHidden = false;
  function notice(force) {
    let text = "", short = "";   // short: the one line shown on phones (a tap on it shows the whole text)
    if (INAPP) {
      text = (INAPP === "app" ? "You're in an app's built-in browser." : "You're in the " + INAPP + " browser.")
        + " It can't save your video and may not keep you signed in. Tap ••• (top right), then “Open in " + (IOS ? "Safari" : "browser")
        + "”. Or copy the link and paste it in " + (IOS ? "Safari." : "Chrome.");
      short = "To save your video, open this page in " + (IOS ? "Safari." : "your browser.");
    }
    else if (!canExport) { text = "This browser can't make video files. To export, open this page in an up-to-date Chrome, Edge or Safari. You can still try everything here."; short = "This browser can't export: use Chrome, Edge or Safari."; }
    else if (!aacOk) { text = "In this browser the sound of your video will be in Opus, which iPhones and TikTok often can't play. For a video that plays everywhere, export from Safari, or from Chrome or Edge on a phone, Windows or a Mac."; short = "Sound from this browser may not play on iPhone or TikTok."; }
    if (force) { noticeHidden = false; $("slNotice").classList.add("open"); }
    $("slNoticeText").textContent = text; $("slNoticeShort").textContent = short;
    $("slNotice").hidden = !text || noticeHidden; $("slNoticeCopy").hidden = !INAPP;
  }
  // phones show these warnings on one line: a tap on the text opens the whole of it, another tap closes it
  for (const id of ["slNotice", "slLag"]) $(id).querySelector("p").addEventListener("click", () => $(id).classList.toggle("open"));
  $("slNoticeHide").addEventListener("click", () => { noticeHidden = true; $("slNotice").hidden = true; });
  $("slNoticeCopy").addEventListener("click", async () => {
    const url = location.origin + location.pathname, b = $("slNoticeCopy");
    try { await navigator.clipboard.writeText(url); b.textContent = "Link copied"; }
    catch { window.prompt("Copy this link, then paste it in " + (IOS ? "Safari" : "Chrome") + ":", url); }
  });
  notice();
  if (canExport) aacSupported().then(ok => { aacOk = ok; notice(); });

  let starting = false, aacWarned = false;
  $("slExport").addEventListener("click", async () => {
    if (busy || starting) return;
    track("export_click", cur);
    if (blocker()) { setErr(blocker()); return; }
    if (!canExport) { notice(true); $("slNotice").scrollIntoView({ block: "nearest" }); return; }
    // the wall comes before the sign-in: the person learns at once what the video needs (a subscriber signs in from the box)
    if (!paid() && !FREE_EXPORT) { track("pay_wall", cur); openPlans(true); return; }
    if (!paid()) { const u = proUses(); if (u.length) { track("pro_wall", u.join(" + ")); openPlans(u); return; } }
    if (!signedIn()) { openAuth(true); return; }
    starting = true;
    try { aacOk = await aacSupported(); } finally { starting = false; }
    if (!aacOk && !aacWarned) {   // warned once, before minutes go into a file that may not play
      aacWarned = true; notice(true);
      setErr("Heads-up: in this browser the sound will be in Opus, which iPhones and TikTok often can't play. Tap Export again to export anyway.");
      return;
    }
    setErr(""); $("slBar").style.width = "0%"; $("slStatus").textContent = "Starting…";
    if (tmOn() && !tmValid()) {   // the settings changed since the Timing step: worked out again first
      starting = true; $("slExport").disabled = true; $("slStatus").textContent = "Working out the timing…"; $("slProgress").hidden = false;
      try { await tmCompute(); } finally { starting = false; $("slExport").disabled = NOSB; $("slProgress").hidden = true; }
      if (!tmValid()) return;
    }
    window.exportCutAt = 0;
    if (tmOn() && tm.cut > 0) {   // where the export stops: the video's length is needed (measured already, almost always)
      let end = knownEnd;
      if (!end) { starting = true; $("slStatus").textContent = "Measuring the video…"; try { end = (await SLSmooth.full(getParams())).end; } catch {} finally { starting = false; } }
      if (end && cutOf(end) > 0) window.exportCutAt = Math.round((end - cutOf(end)) * 10) / 10;
    }
    $("btnExport").click();
  });
  $("slCancel").addEventListener("click", () => $("btnExportStop").click());

  /* ------------------------------------------------------------ during the export: the screen stays on (when the browser
     allows it), and the person knows to keep the tab in front (browsers slow down hidden tabs a lot) */
  let wake = null, wentHidden = false;
  async function keepAwake(on) {
    try {
      if (on && !wake && navigator.wakeLock && document.visibilityState === "visible") {
        const w = await navigator.wakeLock.request("screen"); wake = w; w.addEventListener("release", () => { if (wake === w) wake = null; });
      } else if (!on && wake) { const w = wake; wake = null; await w.release(); }
    } catch { wake = null; }
  }
  document.addEventListener("visibilitychange", () => {
    if (!busy) return;
    if (document.hidden) { wentHidden = true; return; }
    keepAwake(true);   // the browser gives the screen lock back when the tab is hidden
    if (wentHidden) { $("slKeep").textContent = "The export slowed down while this tab was in the background: browsers pause hidden tabs. Keep it open and in front until it's done."; $("slKeep").classList.add("warn"); }
  });
  new MutationObserver(() => {
    const was = busy; busy = $("btnExport").disabled;
    $("slExport").disabled = busy || NOSB; $("slProgress").hidden = !busy; $("slShuffle").disabled = $("slSurprise").disabled = busy;
    if (busy && !was) { wentHidden = false; $("slKeep").textContent = "Keep this tab open until it's done."; $("slKeep").classList.remove("warn"); keepAwake(true); }
    if (!busy && was) {
      keepAwake(false); window.exportCutAt = 0;
      if ($("expStatus").classList.contains("err")) { setErr($("expStatus").textContent); track("export_fail", $("expStatus").textContent.slice(0, 180)); }
    }
  }).observe($("btnExport"), { attributes: true, attributeFilter: ["disabled"] });

  /* ------------------------------------------------------------ the finished video. Exports cost nothing and are unlimited:
     the server is only told, for the "Your exports" list of the account box (function log_export,
     _outils/supabase_modele_gratuit.sql). If it does not answer, the video is delivered all the same. */
  function logExport() {
    if (OFFLINE || !sb) return;
    try { Promise.resolve(sb.rpc("log_export", { theme: cur })).catch(() => {}); } catch {}
  }
  const TAGS = { crusher: "#satisfying #oddlysatisfying #physics #asmr #fyp", music: "#satisfying #music #beatdrop #oddlysatisfying #fyp", bounce: "#satisfying #bouncingball #oddlysatisfying #asmr #fyp", spiral: "#satisfying #oddlysatisfying #ballgame #asmr #fyp", bite: "#bite #animalfacts #biteforce #satisfying #fyp" };
  const HOOKS = { crusher: "Wait for it… 😳", music: "Turn the sound on 🔊", bounce: "Watch it grow until the end 🎵", spiral: "How many balls to break them all? 😳", bite: "Who has the strongest bite? 🦷" };
  function resultExtras() {   // a caption to paste, and for the free plan a quiet word about the watermark
    const th = themeOf(cur).k;
    $("slLeft").textContent = "";
    const top = $("textTop").value.trim().replace(/\s+/g, " ") || HOOKS[th], bot = $("textBot").value.trim().replace(/\s+/g, " ");
    $("slCaption").value = top + (bot ? "\n" + bot : "") + "\n\n" + TAGS[th];
    $("slCopyCaption").textContent = "Copy the caption";
    $("slUpsell").hidden = paid();
  }
  $("slCopyCaption").addEventListener("click", async () => {
    const t = $("slCaption"), b = $("slCopyCaption");
    try { await navigator.clipboard.writeText(t.value); } catch { t.select(); try { document.execCommand("copy"); } catch {} }
    b.textContent = "Copied"; track("caption_copy");
  });
  $("slAgain").addEventListener("click", () => {   // the same settings, a new run, playing at once
    $("slResult").close(); track("again");
    if (!busy) $("btnRandSeed").click();
    (tmOn() ? tmCompute() : Promise.resolve()).then(() => setTimeout(() => { if (!playing) $("btnPlay").click(); }, 0));
  });
  $("slSeePlans").addEventListener("click", () => { $("slResult").close(); openPlans(); });
  let shareFile = null;
  function deliver(blob, name) {
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = URL.createObjectURL(blob);
    $("slVideo").src = lastUrl; $("slDownload").href = lastUrl; $("slDownload").download = name;
    shareFile = null;   // "Save / Share": on an iPhone, this is how a video goes into Photos
    try { const f = new File([blob], name, { type: "video/mp4" }); if (navigator.canShare && navigator.canShare({ files: [f] })) shareFile = f; } catch {}
    const phone = matchMedia("(pointer:coarse)").matches;
    $("slShare").hidden = !shareFile;
    $("slShare").classList.toggle("gold", !!shareFile && phone); $("slDownload").classList.toggle("gold", !(shareFile && phone));
    resultExtras();
    $("slResult").showModal();
    if (!(shareFile && phone)) $("slDownload").click();   // a computer: the download starts by itself; a phone: the person picks
  }
  $("slShare").addEventListener("click", async () => {
    if (!shareFile) return;
    try { await navigator.share({ files: [shareFile], title: "My satisfying video" }); }
    catch (e) { if (!e || e.name !== "AbortError") $("slDownload").click(); }
  });
  window.saveFile = async function (blob) {   // replaces the Atelier's own "save the file"
    const name = "satisfying-lab-" + cur + "-" + getParams().seed + ".mp4";
    logExport(); track("export_ok", cur + (paid() ? " (pro)" : " (free)") + (BGFX.mode !== "none" && VARIANTS[cur].tool === "crush" ? " bg" : "")); deliver(blob, name); bgNext();
    return "Done.";
  };

  /* ------------------------------------------------------------ buttons with some weight: a short sound, a ripple, a tiny buzz on phones */
  let uiCtx = null;
  function uiSound(kind) {
    if (muted) return;
    try {
      uiCtx = uiCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (uiCtx.state === "suspended") uiCtx.resume();
      const now = uiCtx.currentTime, out = uiCtx.createGain(); out.connect(uiCtx.destination);
      const blip = (type, f0, f1, len, vol, at) => {
        const o = uiCtx.createOscillator(), g = uiCtx.createGain(), t = now + (at || 0);
        o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
      };
      // low, soft sounds only (no high notes)
      if (kind === "big") { blip("sine", 130, 48, 0.2, 0.3); blip("sine", 196, 150, 0.12, 0.08, 0.01); }   // the gold buttons: a deep thump
      else if (kind === "pick") { blip("sine", 170, 80, 0.09, 0.2); }                                       // choosing something: a short knock
      else { blip("sine", 120, 58, 0.08, 0.17); }                                                           // everything else: a lower knock
    } catch {}
  }
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  document.addEventListener("pointerdown", e => {
    const b = e.target.closest && e.target.closest("button, a.sl-btn, .more summary");
    if (!b || b.disabled || b.closest(".panel")) return;
    uiSound(b.classList.contains("gold") ? "big" : b.hasAttribute("aria-pressed") ? "pick" : "tick");
    if (navigator.vibrate) { try { navigator.vibrate(b.classList.contains("gold") ? 14 : 7); } catch {} }
    if (calm || b.matches(".x")) return;
    const r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, s = el("span", { class: "rip" });
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.append(s); s.addEventListener("animationend", () => s.remove());
    b.classList.remove("hit"); void b.offsetWidth; b.classList.add("hit");
  }, true);

  /* ------------------------------------------------------------ fonts (served by this site: studio/fonts.css). Montserrat
     comes at once (the watermark, the counters); the font of the text style in use, and Poppins for the Music counter,
     come when they are used; the Text panel brings the others for its previews. Before an export the engine waits for
     every one of them (slFontsAll), so a video always gets its real fonts, exactly as before. */
  const fontAsked = new Set();
  function needFonts(list) {
    const todo = list.filter(f => f && !fontAsked.has(f)); if (!todo.length) return;
    for (const f of todo) fontAsked.add(f);
    Promise.all(todo.map(f => document.fonts.load(f, "AZaz?!éÀ").catch(() => {}))).then(() => {
      fontsVersion++; renderer.tkey = ""; renderTextStyles(); if (!playing) renderer.draw(sim);   // drawn again with the real font
    });
  }
  function fontsInUse() {
    const P = getParams(), st = TEXT_STYLES.find(s => s.id === P.textStyle), tf = P.textFont && TEXT_FONTS[P.textFont];
    needFonts([st && st.font(72), tf && tf.font(72), P.layers ? '800 72px "Poppins"' : null]);
  }
  { const base = window.onParamsChanged;
    window.onParamsChanged = function (k) { const r = base.apply(this, arguments); if (k === "textStyle" || k === "textFont") fontsInUse(); return r; };
  }

  /* ------------------------------------------------------------ start */
  $("satDur").min = "0.5";
  paint(); refresh();
  if (/[?&]paid=1/.test(location.search)) {   // back from the payment page: the server needs a few seconds to add the credits
    window.history.replaceState(null, "", location.pathname);   // window.history: "history" alone is the function of the account box, above
    thanking = true; $("slWm").textContent = "Thank you! Your lifetime access is being activated…";
    let n = 0; const t = setInterval(async () => { await refresh(); if (paid() || ++n > 10) { clearInterval(t); thanking = false; planHint(); } }, 2500);
  }
  // The Atelier has a "simple mode", on by default, in which it replaces most of the Music settings by fixed values
  // (10,000 layers and so on): the controls of the studio would then change nothing. The studio is its own simple panel.
  { const box = $("simpleMode"); if (box && box.checked) { box.checked = false; box.dispatchEvent(new Event("change")); } }
  const saved = get(VKEY, ""), hadSettings = !!get("sl-studio-v1", "");
  // the engine saves how the video ends as two yes/no values, and does not put the choice back by itself
  try { const s0 = JSON.parse(get("sl-studio-v1", "null")); if (s0 && "pressure" in s0) $("endMode").value = s0.pressure ? "pressure" : s0.explode ? "explode" : "steady"; } catch {}
  // « Stay full » used to last 120 s by default (the engine's value); since 2026-12-04 it is 30 s: saved settings still at 120 move to 30 once
  // Music: the video now ends with its last escape (the visualiser after it was 6 s by default until 2026-12-05)
  if (get("sl-music-tail0", "") !== "1") { if (+$("lyTail").value === 6) setv("lyTail", 0); put("sl-music-tail0", "1"); }
  // then (2026-12-05) a 1 s ending with a text and an exit
  if (get("sl-music-end1", "") !== "1") { if (+$("lyTail").value === 0) setv("lyTail", 1); if (!$("lyEndText").value.trim()) setv("lyEndText", "ESCAPED!"); put("sl-music-end1", "1"); }
  if (get("sl-stay30", "") !== "1") { if (+$("maxDur").value === 120) setv("maxDur", 30); put("sl-stay30", "1"); }
  const v0 = VARIANTS[saved];
  // a link from the home page can ask for one kind of video: studio/?make=jaws (a kind: paddles, horseshoes, jaws, wiper, hooks,
  // arms, layers, grow) or studio/?make=music (a theme: its first kind). Anything else is ignored. The address is then
  // cleaned, so that reloading the page does not start that kind from its defaults again.
  let asked = "";
  try {
    const q = new URLSearchParams(location.search), m = (q.get("make") || "").toLowerCase();
    // where the visit comes from (?src=ig from the Instagram bio, through the Bite Force page): noted once with the visit
    const src = (q.get("src") || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 20);
    if (src) { track("source", src); q.delete("src"); if (!m) { const rest = q.toString(); window.history.replaceState(null, "", location.pathname + (rest ? "?" + rest : "") + location.hash); } }
    if (m) {
      asked = Object.prototype.hasOwnProperty.call(VARIANTS, m) ? m : ((THEMES.find(t => t.k === m) || {}).variants || [""])[0];
      q.delete("make"); const rest = q.toString();
      window.history.replaceState(null, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
    }
  } catch {}
  const keepSaved = v0 && hadSettings && (v0.tool !== "crush" || $("mech").value === v0.defaults.mech);
  if (asked && !(keepSaved && asked === saved)) { choose(asked, true); track("deep_link", asked); }
  else if (keepSaved) choose(saved, false);
  else choose("horseshoes", true);   // the free crusher: a new visitor can export what they see
  fontsReady.then(() => { if (!playing) renderer.draw(sim); });
  track("open", [NOSB && "account service missing", INAPP && "in-app " + INAPP, !canExport && "no video encoder"].filter(Boolean).join(", ") || null);
  if (canExport) aacSupported().then(ok => { if (!ok) track("no_aac"); });
})();
