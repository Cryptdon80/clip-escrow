/* Elite 3D vault behaviour. Pointer parallax through CSS variables,
   idle sway in CSS, animations pause offscreen and when the tab is
   hidden, and reduced motion turns movement off while keeping the
   solid layered scene. Transform only, no layout work per frame. */
(function () {
  var stage = document.getElementById("stage");
  var card = document.getElementById("vaultCard");
  if (!stage || !card) return;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  // First screen rule: the solid vault sits inside the word stack hero,
  // under the lede, so mobile sees the 3D before any scrolling.
  var clHero = document.querySelector(".cl-hero");
  if (clHero && !clHero.contains(stage)) {
    var anchor = clHero.querySelector(".sx-tiles") || clHero.querySelector(".cl-ctas");
    if (anchor) clHero.insertBefore(stage, anchor); else clHero.appendChild(stage);
  }
  function parallax() {
    if (reduced.matches) return;
    stage.addEventListener("pointermove", function (e) {
      var r = stage.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - 0.5;
      var y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty("--v3ry", (x * 13).toFixed(2) + "deg");
      card.style.setProperty("--v3rx", (-y * 9).toFixed(2) + "deg");
    }, { passive: true });
    stage.addEventListener("pointerleave", function () {
      card.style.setProperty("--v3ry", "0deg");
      card.style.setProperty("--v3rx", "0deg");
    }, { passive: true });
  }
  parallax();
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        stage.classList.toggle("v3-paused", !en.isIntersecting || document.hidden);
      });
    }, { threshold: 0.04 });
    io.observe(stage);
  }
  document.addEventListener("visibilitychange", function () {
    stage.classList.toggle("v3-paused", document.hidden);
  });
  if (typeof module !== "undefined" && module.exports) module.exports = { reducedMotionAware: true };
})();
