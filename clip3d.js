/* ClipEscrow 3D features, 24 Dec 2026.
   Cube faces are the four guard stages. Drag to turn it, or tap a stage.
   Pool tower heights come from SuperTools.payoutExplorer, which runs the
   same ClipEscrowCore guard maths as the vault. Simulated only: the
   Solidity draft is not deployed and no funds move. */
(function (root) {
  "use strict";
  var STAGES = [
    { id: "lock", label: "Lock", angle: -18,
      guard: "Brand locks the full pool first. Clippers post knowing the money already exists.",
      refuse: "Release before funding is refused by the state machine." },
    { id: "clip", label: "Clip", angle: -108,
      guard: "Clipper submits the clip link against the funded campaign. Duplicate clips are blocked.",
      refuse: "The same clip twice, or brand self dealing, is refused." },
    { id: "proof", label: "Proof", angle: -198,
      guard: "View proof lands and a reviewer checks it against the floor, cap and velocity flag.",
      refuse: "Under the view floor pays zero and cannot be approved." },
    { id: "paid", label: "Paid", angle: -288,
      guard: "Approved proof releases views over 1,000 times CPM, capped by clip cap and pool left.",
      refuse: "Double release is refused. Dispute freezes release." }
  ];
  function stageAt(i) { return STAGES[((i % 4) + 4) % 4]; }
  function towerHeights(pool, payout) {
    pool = Math.max(1, pool); payout = Math.min(pool, Math.max(0, payout));
    var held = Math.round((pool - payout) * 100) / 100;
    function h(v) { return Math.round(26 + (v / pool) * 164); }
    return { locked: h(pool), released: h(payout), held: h(held), heldAmount: held };
  }
  var api = { STAGES: STAGES, stageAt: stageAt, towerHeights: towerHeights };
  root.Clip3D = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  var cube = document.getElementById("c3Cube");
  var stage = document.getElementById("c3Stage");
  var guard = document.getElementById("c3Guard");
  var buttons = Array.prototype.slice.call(document.querySelectorAll(".c3-steps button"));
  if (!cube || !stage) return;
  var current = 0, rotY = STAGES[0].angle, rotX = -14, auto = null;
  var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function render() {
    cube.style.transform = "rotateX(" + rotX + "deg) rotateY(" + rotY + "deg)";
  }
  function select(i, fromDrag) {
    current = ((i % 4) + 4) % 4;
    var s = STAGES[current];
    if (!fromDrag) {
      /* Turn the short way to the face, never spin a full loop back. */
      var target = s.angle;
      while (target - rotY > 180) target -= 360;
      while (target - rotY < -180) target += 360;
      rotY = target; rotX = -14; render();
    }
    buttons.forEach(function (b, k) {
      b.classList.toggle("active", k === current);
      b.setAttribute("aria-pressed", String(k === current));
    });
    guard.innerHTML = "<b>" + s.label + ".</b> " + s.guard +
      "<br><b>Guard:</b> " + s.refuse;
  }
  buttons.forEach(function (b, k) {
    b.addEventListener("click", function () { stopAuto(); select(k); });
  });

  /* Drag to rotate. Vertical page scroll still works: touch-action pan-y. */
  var dragging = false, startX = 0, startY = 0, baseY = 0, baseX = 0;
  stage.addEventListener("pointerdown", function (e) {
    dragging = true; startX = e.clientX; startY = e.clientY;
    baseY = rotY; baseX = rotX; cube.classList.add("dragging");
    stage.setPointerCapture(e.pointerId); stopAuto();
  });
  stage.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    rotY = baseY + (e.clientX - startX) * 0.55;
    rotX = Math.max(-42, Math.min(24, baseX - (e.clientY - startY) * 0.3));
    render();
  });
  function endDrag() {
    if (!dragging) return;
    dragging = false; cube.classList.remove("dragging");
    var nearest = Math.round((-18 - rotY) / 90);
    select(nearest);
  }
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  function startAuto() {
    if (reduced || auto) return;
    auto = setInterval(function () { select(current + 1); }, 3600);
  }
  function stopAuto() { if (auto) { clearInterval(auto); auto = null; } }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) startAuto(); else stopAuto(); });
    }, { threshold: 0.35 }).observe(stage);
  }
  select(0);

  /* Pool tower, driven by the payout explorer guard maths. */
  var slider = document.getElementById("c3Views");
  var out = document.getElementById("c3Out");
  var cols = {
    locked: document.getElementById("c3ColLocked"),
    released: document.getElementById("c3ColReleased"),
    held: document.getElementById("c3ColHeld")
  };
  var amounts = {
    locked: document.getElementById("c3AmtLocked"),
    released: document.getElementById("c3AmtReleased"),
    held: document.getElementById("c3AmtHeld")
  };
  var viewsLabel = document.getElementById("c3ViewsLabel");
  function updateTower() {
    if (!slider || !root.SuperTools || !root.ClipEscrowCore) return;
    var views = +slider.value;
    var r = root.SuperTools.payoutExplorer(root.ClipEscrowCore,
      { budget: 500, cpm: 1.5, cap: 120, floor: 10000, views: views, hours: 48 });
    var t = towerHeights(500, r.payout);
    cols.locked.style.height = t.locked + "px";
    cols.released.style.height = t.released + "px";
    cols.held.style.height = t.held + "px";
    amounts.locked.textContent = "500.00";
    amounts.released.textContent = r.payout.toFixed(2);
    amounts.held.textContent = t.heldAmount.toFixed(2);
    viewsLabel.textContent = views.toLocaleString() + " verified views";
    out.innerHTML = views < 10000
      ? "Under the 10,000 view floor, so payout is <b>0.00 USDG</b> and the full pool stays held. " + r.reason
      : "Payout <b>" + r.payout.toFixed(2) + " USDG</b>. " + r.reason +
        " Gross before caps: " + r.gross.toFixed(2) + " USDG. Cap binds at " +
        r.viewsToCap.toLocaleString() + " views.";
  }
  if (slider) {
    slider.addEventListener("input", updateTower);
    updateTower();
  }
})(typeof window !== "undefined" ? window : globalThis);
