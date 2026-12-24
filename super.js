/* Menu guarantee, 24 Dec 2026. Every menu link closes the panel in the
   capture phase, before the browser follows the link or jumps to the hash.
   Escape, hash change and scrim taps close it too. Aria state stays in sync
   and the closed panel is inert, so it cannot sit over the page at the top. */
(function () {
  if (typeof document === "undefined") return;
  var burger = document.getElementById("burger");
  var menu = document.getElementById("mobilemenu") || document.getElementById("menu");
  if (!burger || !menu) return;
  document.querySelectorAll(".cl-burger,.cl-panel,[class*='email-pill'],[class*='mail-pill']").forEach(function (el) { el.remove(); });
  if (!burger.getAttribute("aria-controls")) burger.setAttribute("aria-controls", menu.id);
  var hiddenPattern = menu.hasAttribute("hidden") || menu.id === "mobilemenu";
  function isOpen() { return hiddenPattern ? !menu.hidden : menu.classList.contains("open"); }
  function sync() {
    var open = isOpen();
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    burger.classList.toggle("open", open);
    menu.setAttribute("aria-hidden", String(!open));
    if ("inert" in menu) menu.inert = !open;
  }
  function closeMenu() {
    menu.classList.remove("open");
    if (hiddenPattern) menu.hidden = true;
    var scrim = document.getElementById("scrim");
    if (scrim) scrim.classList.remove("show");
    document.body.classList.remove("menu-open", "menuOpen", "nav-open", "cl-open");
    document.body.style.overflow = "";
    sync();
  }
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a") : null;
    if (a && menu.contains(a)) closeMenu();
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isOpen()) { closeMenu(); burger.focus(); }
  }, true);
  window.addEventListener("hashchange", closeMenu);
  window.addEventListener("pageshow", closeMenu);
  var scrimEl = document.getElementById("scrim");
  if (scrimEl) scrimEl.addEventListener("click", closeMenu);
  burger.addEventListener("click", function () { setTimeout(sync, 0); });
  var closeBtn = document.getElementById("menuClose");
  if (closeBtn) closeBtn.addEventListener("click", function () { setTimeout(sync, 0); });
  if (typeof MutationObserver !== "undefined") {
    new MutationObserver(sync).observe(menu, { attributes: true, attributeFilter: ["class", "hidden"] });
  }
  closeMenu();
})();

/* ClipEscrow new tools. Payout maths runs through ClipEscrowCore itself.
   The Solidity draft in contracts/ClipEscrow.sol is not deployed. */
(function (root) {
  "use strict";
  var DEMO_BRAND = "0xB4a9d0000000000000000000000000000000BEEF";
  function payoutExplorer(core, opts) {
    var e = core.createEscrow({ brandWallet: DEMO_BRAND, title: "Explorer", budget: opts.budget,
      cpm: opts.cpm, perClipCap: opts.cap, minViews: opts.floor });
    core.fund(e);
    var calc = core.computePayout(e, opts.views);
    var perHour = opts.hours > 0 ? opts.views / opts.hours : 0;
    return { payout: calc.payout, gross: calc.gross || 0, reason: calc.reason,
      remainingAfter: Math.round((opts.budget - calc.payout) * 100) / 100,
      viewsToCap: Math.ceil(opts.cap / opts.cpm * 1000),
      viewsPerHour: Math.round(perHour), velocityFlag: perHour > 250000 };
  }
  function splitPlan(pool, clips, cpm, cap, floor) {
    clips = Math.max(1, Math.floor(clips));
    var maxIfAllCap = Math.round(clips * cap * 100) / 100;
    return { clips: clips, equalShare: Math.round(pool / clips * 100) / 100,
      maxIfAllCap: maxIfAllCap, shortfall: Math.round(Math.max(0, maxIfAllCap - pool) * 100) / 100,
      viewsToCapEach: Math.ceil(cap / cpm * 1000), viewsToFloorTotal: clips * floor,
      fullyCovered: maxIfAllCap <= pool };
  }
  var api = { payoutExplorer: payoutExplorer, splitPlan: splitPlan };
  root.SuperTools = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;
  var tiles=document.querySelector(".sx-tiles"),clHero=document.querySelector(".cl-hero");
  if(tiles&&clHero){var ctas=clHero.querySelector(".cl-ctas");if(ctas)clHero.insertBefore(tiles,ctas);else clHero.appendChild(tiles);}
  function num(id) { return +document.getElementById(id).value; }
  var payBtn = document.getElementById("sx-payout-run");
  if (payBtn) payBtn.addEventListener("click", function () {
    var out = document.getElementById("sx-payout-out");
    try {
      var r = payoutExplorer(root.ClipEscrowCore, { budget: num("sx-pay-budget"), cpm: num("sx-pay-cpm"),
        cap: num("sx-pay-cap"), floor: num("sx-pay-floor"), views: num("sx-pay-views"), hours: num("sx-pay-hours") });
      out.innerHTML = '<div class="sx-big">' + r.payout.toFixed(2) + " USDG</div>" +
        "<table><tr><th>Why</th><td>" + r.reason + " Gross before caps: " + r.gross.toFixed(2) + " USDG.</td></tr>" +
        "<tr><th>Left in pool after</th><td>" + r.remainingAfter.toFixed(2) + " USDG</td></tr>" +
        "<tr><th>Views to hit the cap</th><td>" + r.viewsToCap.toLocaleString() + "</td></tr>" +
        "<tr><th>Velocity</th><td>" + r.viewsPerHour.toLocaleString() + " views per hour" + (r.velocityFlag ? ". Over the 250,000 flag line, a reviewer should check for botted traffic." : ", under the 250,000 flag line.") + "</td></tr></table>" +
        '<p class="sx-note" style="margin:8px 0 0">Simulated escrow, same guard maths as the vault. No chain, no wallet, no funds move.</p>';
    } catch (err) { out.textContent = err.message; }
  });
  var splitBtn = document.getElementById("sx-split-run");
  if (splitBtn) splitBtn.addEventListener("click", function () {
    var r = splitPlan(num("sx-split-pool"), num("sx-split-clips"), num("sx-split-cpm"), num("sx-split-cap"), num("sx-split-floor"));
    document.getElementById("sx-split-out").innerHTML =
      "<table><tr><th>Equal share per clip</th><td>" + r.equalShare.toFixed(2) + " USDG across " + r.clips + " clips</td></tr>" +
      "<tr><th>If every clip hits the cap</th><td>" + r.maxIfAllCap.toFixed(2) + " USDG total, " + (r.fullyCovered ? "fully covered by the pool." : "which is " + r.shortfall.toFixed(2) + " USDG more than the pool. Late clips would be capped by what is left.") + "</td></tr>" +
      "<tr><th>Views to cap, each clip</th><td>" + r.viewsToCapEach.toLocaleString() + "</td></tr>" +
      "<tr><th>Views before anything pays</th><td>" + r.viewsToFloorTotal.toLocaleString() + " across all clips at the floor</td></tr></table>" +
      '<p class="sx-note" style="margin:8px 0 0">Planning maths only. The Solidity draft in contracts/ClipEscrow.sol mirrors these guards and is not deployed.</p>';
  });
})(typeof window !== "undefined" ? window : globalThis);
