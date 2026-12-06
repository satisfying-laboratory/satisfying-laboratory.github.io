/* LAUNCH SWITCH, shared by every page of the site (home page, guides, About).
   false: the waitlist ("Coming soon", founding spots, "Join the waitlist").
   true:  the studio is open ("Open the studio", "Make this one").
   Change this one word on launch day, then publish. */
var LAUNCHED = true;

/* Preview, on this computer only: open any page with ?launched=1 to see the launched site without touching the switch.
   The choice follows you from page to page until you close the tab, or open a page with ?launched=0. */
(function () {
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  try {
    var m = /[?&]launched=([01])/.exec(location.search);
    if (m) sessionStorage.setItem('sl-preview-launched', m[1]);
    if (sessionStorage.getItem('sl-preview-launched') === '1') LAUNCHED = true;
  } catch (e) {}
})();

if (LAUNCHED) document.documentElement.className += ' launched';
