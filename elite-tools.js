/* Super tools: proof packet builder and pool stress test.
   Both run the same core guards as the vault. */
(function () {
  var C = window.ClipEscrowCore;
  if (!C) return;
  function $(id) { return document.getElementById(id); }
  var lastPacket = null;
  function buildPacket() {
    lastPacket = C.proofPacket({
      clipUrl: $("sx-proof-url").value,
      clipperWallet: $("sx-proof-wallet").value,
      verifiedViews: Number($("sx-proof-views").value),
      hoursLive: Number($("sx-proof-hours").value),
      source: "platform counter"
    });
    return lastPacket;
  }
  $("sx-proof-run").addEventListener("click", function () {
    try {
      var p = buildPacket();
      var v = C.verifyProofPacket(p);
      $("sx-proof-out").innerHTML = "<strong>" + p.code + "</strong> for " + p.clip +
        ". Views " + p.verifiedViews.toLocaleString() + " over " + p.hoursLive + "h, velocity " +
        p.velocityPerHour.toLocaleString() + " per hour" + (p.velocityFlag ? ", flagged for the reviewer" : "") +
        ". " + v.reason;
    } catch (err) { $("sx-proof-out").textContent = err.message; }
  });
  $("sx-proof-tamper").addEventListener("click", function () {
    try {
      if (!lastPacket) buildPacket();
      var edited = JSON.parse(JSON.stringify(lastPacket));
      edited.verifiedViews = edited.verifiedViews + 50000;
      var v = C.verifyProofPacket(edited);
      $("sx-proof-out").innerHTML = "Views edited to " + edited.verifiedViews.toLocaleString() +
        " after the packet was made. Verification: <strong>" + (v.ok ? "passed" : "rejected") + "</strong>. " + v.reason;
    } catch (err) { $("sx-proof-out").textContent = err.message; }
  });
  $("sx-stress-run").addEventListener("click", function () {
    try {
      var r = C.stressTest({
        budget: Number($("sx-stress-pool").value),
        clips: Number($("sx-stress-clips").value),
        medianViews: Number($("sx-stress-median").value),
        cpm: Number($("sx-stress-cpm").value),
        perClipCap: Number($("sx-stress-cap").value),
        minViews: Number($("sx-stress-floor").value),
        runs: 500, seed: 20261226
      });
      $("sx-stress-out").innerHTML = "<strong>" + r.exhaustionRate + "%</strong> of " + r.runs +
        " runs squeeze late clips. Average paid <strong>" + r.averagePaid.toFixed(2) + " USDG</strong>, average clips paid " +
        r.averageClipsPaid + " of " + r.clips + ", 90th percentile payout " + r.p90Paid.toFixed(2) + " USDG. " + r.verdict;
    } catch (err) { $("sx-stress-out").textContent = err.message; }
  });
  $("sx-inc-run").addEventListener("click", function () {
    try {
      var r = C.incrementalSettlement({
        budget: Number($("sx-inc-pool").value),
        cpm: Number($("sx-inc-cpm").value),
        perClipCap: Number($("sx-inc-cap").value),
        minViews: Number($("sx-inc-floor").value),
        trancheViews: 10000, optimisticPct: 80,
        readings: [12000, 34000, 61000, 80000],
        finalViews: Number($("sx-inc-final").value)
      });
      var lines = r.rows.map(function (row) {
        return row.views.toLocaleString() + " views: earned " + row.earned.toFixed(2) +
          ", paid early " + row.optimisticPaid.toFixed(2) + ", holdback " + row.holdback.toFixed(2) + " USDG";
      });
      $("sx-inc-out").innerHTML = lines.join("<br>") + "<br><strong>Final " + r.finalViews.toLocaleString() +
        " views: earned " + r.finalEarned.toFixed(2) + " USDG.</strong> " + r.verdict;
    } catch (err) { $("sx-inc-out").textContent = err.message; }
  });
})();
