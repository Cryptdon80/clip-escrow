(function () {
  "use strict";
  var C = window.ClipEscrowCore;
  var DEMO_BRAND = "0xB4a9d0000000000000000000000000000000BEEF";
  var DEMO_CLIPPER = "0xC11190000000000000000000000000000000CAFE";
  var wallet = null, role = "brand", escrow = null, clipCount = 0;

  function $(id) { return document.getElementById(id); }
  var toastTimer = null;
  function toast(msg, isError) {
    var t = $("toast");
    t.textContent = msg;
    t.className = "toast show" + (isError ? " error" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = "toast"; }, 4200);
  }
  function guard(fn) {
    try { fn(); render(); }
    catch (err) { toast(err.message, true); render(); }
  }
  function needEscrow() { if (!escrow) throw new Error("Create and lock a campaign first, step 1."); }
  function needRole(r, action) {
    if (role !== r) throw new Error("Switch to the " + r + " role to " + action + ". One wallet should not grade its own homework.");
  }

  // Menu
  var menu = $("menu"), burger = $("burger");
  function setMenu(open) {
    menu.hidden = !open;
    burger.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
  }
  burger.addEventListener("click", function () { setMenu(menu.hidden); });
  $("menuClose").addEventListener("click", function () { setMenu(false); });
  menu.querySelectorAll("a").forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setMenu(false); });

  // Wallet
  function connect(address) {
    if (!C.isWallet(address)) { toast("That is not a valid 0x address with 40 hex characters.", true); return; }
    wallet = address.trim();
    $("walletLabel").textContent = "Connected: " + C.short(wallet);
    $("walletSub").textContent = "Address connected for the vault walkthrough. Wallet signing joins on the Arbitrum roadmap.";
    $("navWallet").textContent = C.short(wallet);
    toast("Wallet connected: " + C.short(wallet));
  }
  $("demoWalletBtn").addEventListener("click", function () { connect(DEMO_BRAND); });
  $("connectBtn").addEventListener("click", function () { connect($("walletInput").value); });
  $("navWallet").addEventListener("click", function () {
    document.getElementById("vault").scrollIntoView({ behavior: "smooth" });
    if (!wallet) connect(DEMO_BRAND);
  });

  // Roles
  var roleHints = {
    brand: "Acting as Brand. Fund first, then switch roles to feel both sides of the trust problem.",
    clipper: "Acting as Clipper. Submit the clip, then attach view proof. You cannot approve your own proof.",
    reviewer: "Acting as Reviewer. Check the flags and the maths, then approve, reject or dispute."
  };
  document.querySelectorAll(".role").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".role").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      role = btn.dataset.role;
      $("roleHint").textContent = roleHints[role];
    });
  });
  function setRole(r) {
    document.querySelectorAll(".role").forEach(function (b) { b.classList.toggle("active", b.dataset.role === r); });
    role = r;
    $("roleHint").textContent = roleHints[r];
  }

  // Campaign
  $("campaignForm").addEventListener("submit", function (e) {
    e.preventDefault();
    guard(function () {
      if (!wallet) throw new Error("Connect a wallet first. ClipEscrow is wallet first by design.");
      escrow = C.createEscrow({
        title: $("fTitle").value, brandWallet: wallet,
        budget: $("fBudget").value, cpm: $("fCpm").value,
        perClipCap: $("fCap").value, minViews: $("fFloor").value
      });
      C.fund(escrow);
      clipCount = 0;
      toast(escrow.budget.toFixed(2) + " USDG locked. Clippers can post against the pool.");
    });
  });

  $("seedBtn").addEventListener("click", function () {
    guard(function () {
      if (!wallet) connect(DEMO_BRAND);
      escrow = C.createEscrow({ title: $("fTitle").value, brandWallet: wallet, budget: $("fBudget").value, cpm: $("fCpm").value, perClipCap: $("fCap").value, minViews: $("fFloor").value });
      C.fund(escrow);
      clipCount = 1;
      C.submitClip(escrow, { clipperWallet: DEMO_CLIPPER, url: $("clipUrl").value, platform: "Shorts" });
      C.submitProof(escrow, { verifiedViews: Number($("proofViews").value), hoursLive: Number($("proofHours").value), source: "platform counter" });
      C.approve(escrow, "Proof matches the platform counter.");
      C.release(escrow);
      setRole("reviewer");
      toast("Happy path complete: locked, clipped, proven, approved, released. Now try to release again.");
    });
  });

  // Actions
  $("actClip").addEventListener("click", function () {
    guard(function () {
      needEscrow(); needRole("clipper", "submit a clip");
      clipCount++;
      var url = $("clipUrl").value.trim();
      C.submitClip(escrow, { clipperWallet: DEMO_CLIPPER, url: url, platform: "Shorts" });
      toast("Clip submitted by " + C.short(DEMO_CLIPPER) + ". No money moves yet.");
    });
  });
  $("actProof").addEventListener("click", function () {
    guard(function () {
      needEscrow(); needRole("clipper", "attach view proof");
      C.submitProof(escrow, { verifiedViews: Number($("proofViews").value), hoursLive: Number($("proofHours").value), source: "platform counter" });
      toast(escrow.payoutDue > 0 ? "Proof attached. Payout due if approved: " + escrow.payoutDue.toFixed(2) + " USDG." : "Proof attached, but payout due is zero. " + escrow.payoutReason);
    });
  });
  $("actApprove").addEventListener("click", function () {
    guard(function () {
      needEscrow(); needRole("reviewer", "approve proof");
      C.approve(escrow, "Reviewer checked proof and flags.");
      toast("Approved. Release is now legal, exactly once for this clip.");
    });
  });
  $("actRelease").addEventListener("click", function () {
    guard(function () {
      needEscrow(); needRole("reviewer", "release the payout");
      var before = escrow.payoutDue;
      C.release(escrow);
      toast(before.toFixed(2) + " USDG released to the clipper. Ledger updated.");
    });
  });
  $("actDispute").addEventListener("click", function () {
    guard(function () {
      needEscrow();
      C.dispute(escrow, "Dispute opened by " + role + ". Funds stay locked during review.");
      toast("Dispute opened. Release is frozen until it resolves.", true);
    });
  });
  $("actReject").addEventListener("click", function () {
    guard(function () {
      needEscrow(); needRole("reviewer", "reject the clip");
      C.reject(escrow, "Rejected by reviewer. Slot freed for another clip.");
      toast("Clip rejected. The pool stays locked for the next clip.");
    });
  });
  $("actRefund").addEventListener("click", function () {
    guard(function () {
      needEscrow(); needRole("brand", "refund the remainder");
      C.refundRemaining(escrow);
      toast("Remainder refunded to the brand. Escrow closed.");
    });
  });
  $("verifyBtn").addEventListener("click", function () {
    if (!escrow) { toast("Nothing to verify yet. Create a campaign first.", true); return; }
    var v = C.verifyLedger(escrow);
    $("verifyOut").textContent = v.ok ? "Chain intact, " + v.entries + " entries. Invariant holds: " + C.invariant(escrow) + "." : "Broken at entry " + v.at + ": " + v.reason;
    $("verifyOut").style.color = v.ok ? "var(--green)" : "var(--red)";
  });


  // Dispute Court: scripted contested clip plus live rulings on the vault escrow.
  function courtLog(lines) {
    $("courtLog").innerHTML = lines.map(function (line) { return "<li>" + line + "</li>"; }).join("");
  }
  function courtStatus() {
    var el = $("courtStatus");
    if (!el) return;
    if (escrow && escrow.state === "DISPUTED") {
      el.textContent = "Dispute open on " + escrow.title + ". Payout due frozen at " + escrow.payoutDue.toFixed(2) + " USDG. Locked " + escrow.locked.toFixed(2) + ", released " + escrow.released.toFixed(2) + ", still held " + C.remaining(escrow).toFixed(2) + " USDG. Deliver a ruling.";
    } else if (escrow) {
      el.textContent = "Escrow state: " + escrow.state.replace(/_/g, " ") + ". Locked " + escrow.locked.toFixed(2) + ", released " + escrow.released.toFixed(2) + ", refunded " + escrow.refunded.toFixed(2) + ", still held " + C.remaining(escrow).toFixed(2) + " USDG. Invariant holds: " + C.invariant(escrow) + ".";
    }
  }
  $("courtScenarioBtn").addEventListener("click", function () {
    var lines = [];
    guard(function () {
      if (!wallet) connect(DEMO_BRAND);
      escrow = C.createEscrow({ title: "Contested sneaker clip", brandWallet: DEMO_BRAND, budget: 500, cpm: 1.5, perClipCap: 120, minViews: 10000 });
      C.fund(escrow); clipCount = 1;
      lines.push("Brand locks <strong>500.00 USDG</strong> before anyone posts.");
      C.submitClip(escrow, { clipperWallet: DEMO_CLIPPER, url: "https://youtube.com/shorts/contested01", platform: "Shorts" });
      lines.push("Clipper submits the clip. No money moves yet.");
      C.submitProof(escrow, { verifiedViews: 80000, hoursLive: 48, source: "platform counter" });
      lines.push("Proof attached: 80,000 views at 1.50 CPM, capped. Payout due <strong>" + escrow.payoutDue.toFixed(2) + " USDG</strong>.");
      C.dispute(escrow, "Brand contests part of the traffic window.");
      lines.push("Brand opens a dispute. The payout due freezes.");
      try { C.refundRemaining(escrow); lines.push("Refund escape succeeded. That should never happen."); }
      catch (err) { lines.push("Refund escape refused: <strong>" + err.message + "</strong>"); }
      lines.push("Now deliver the ruling on the right. A 60 percent split pays 72.00 USDG and keeps 428.00 USDG held.");
      setRole("reviewer");
      courtLog(lines);
      toast("Dispute open. Refund escape refused. Deliver a ruling.");
    });
    if (lines.length) courtLog(lines);
  });
  function rule(outcome) {
    guard(function () {
      needEscrow();
      var share = Number($("courtShare").value);
      var result = C.resolveDispute(escrow, {
        outcome: outcome, clipperSharePct: share,
        reason: outcome === "split" ? "Reviewer split ruling after checking the traffic window." :
          outcome === "release" ? "Reviewer upheld the view proof in full." : "Reviewer rejected the contested proof."
      });
      courtLog([
        "Ruling delivered: <strong>" + outcome + "</strong>" + (outcome === "split" ? " at " + share + " percent to the clipper" : "") + ".",
        "Paid to clipper: <strong>" + result.paid.toFixed(2) + " USDG</strong>. Still held in the pool: <strong>" + result.held.toFixed(2) + " USDG</strong>.",
        "Ledger chain intact: <strong>" + C.verifyLedger(escrow).ok + "</strong>. Money invariant holds: <strong>" + C.invariant(escrow) + "</strong>.",
        "Next: submit another clip against the held pool, or refund the remainder as the brand."
      ]);
      toast("Ruling recorded. Paid " + result.paid.toFixed(2) + " USDG, held " + result.held.toFixed(2) + " USDG.");
    });
  }
  $("courtReleaseBtn").addEventListener("click", function () { rule("release"); });
  $("courtSplitBtn").addEventListener("click", function () { rule("split"); });
  $("courtRejectBtn").addEventListener("click", function () { rule("reject"); });
  $("courtShare").addEventListener("input", function () { $("courtShareOut").textContent = $("courtShare").value + "%"; });

  // Live payout preview
  function preview() {
    var box = $("calcBox");
    var views = Number($("proofViews").value) || 0;
    if (!escrow) {
      var cpm = Number($("fCpm").value) || 0, cap = Number($("fCap").value) || 0, floor = Number($("fFloor").value) || 0;
      var pay = views < floor ? 0 : Math.min(views / 1000 * cpm, cap);
      box.innerHTML = "Payout preview at these rules: <strong>" + pay.toFixed(2) + " USDG</strong> for " + views.toLocaleString() + " verified views" + (views < floor ? " (under the view floor, pays zero)" : "") + ".";
      return;
    }
    try {
      var calc = C.computePayout(escrow, views);
      box.innerHTML = "Payout preview: <strong>" + calc.payout.toFixed(2) + " USDG</strong> for " + views.toLocaleString() + " verified views. " + calc.reason;
    } catch (err) { box.textContent = err.message; }
  }
  ["proofViews", "fCpm", "fCap", "fFloor"].forEach(function (id) { $(id).addEventListener("input", preview); });

  // Render
  var FLOW = ["DRAFT", "FUNDED", "CLIP_SUBMITTED", "PROOF_SUBMITTED", "APPROVED", "RELEASED"];
  function render() {
    preview();
    var track = $("stateTrack");
    var state = escrow ? escrow.state : "DRAFT";
    var flowIdx = FLOW.indexOf(state);
    track.innerHTML = C.STATES.map(function (s) {
      var cls = s === state ? "on" : (FLOW.indexOf(s) !== -1 && flowIdx !== -1 && FLOW.indexOf(s) < flowIdx ? "done" : "");
      return '<span class="' + cls + '">' + s.replace(/_/g, " ") + "</span>";
    }).join("");

    var locked = escrow ? escrow.locked : 0, released = escrow ? escrow.released : 0;
    var held = escrow ? C.remaining(escrow) : 0;
    $("balances").innerHTML =
      "<div><span>Locked</span><strong>" + locked.toFixed(2) + "</strong></div>" +
      "<div><span>Released</span><strong>" + released.toFixed(2) + "</strong></div>" +
      "<div><span>Still held</span><strong>" + held.toFixed(2) + "</strong></div>";

    $("flags").innerHTML = escrow && escrow.flags.length
      ? escrow.flags.map(function (f) { return "<p>" + f + "</p>"; }).join("") : "";

    $("ledger").innerHTML = escrow && escrow.ledger.length
      ? escrow.ledger.slice().reverse().map(function (en) {
          return "<li><strong>#" + en.seq + " " + en.event.replace(/_/g, " ") + "</strong><span>" + en.detail + "</span><code>hash " + en.hash + " prev " + en.prev + "</code></li>";
        }).join("")
      : '<li><strong>No escrow yet</strong><span>Lock funds in step 1 and the ledger starts writing itself.</span></li>';

    // Hero vault mirrors the stress model
    $("heroId").textContent = escrow ? escrow.id : "CE-DEMO";
    $("heroState").textContent = escrow ? state.replace(/_/g, " ") : "FUNDED";
    $("heroTitle").textContent = escrow ? escrow.title : $("fTitle").value;
    $("heroLocked").textContent = (escrow ? locked : 500).toFixed(2);
    $("heroReleased").textContent = released.toFixed(2);
    $("heroHeld").textContent = (escrow ? held : 500).toFixed(2);
    $("heroBar").style.width = (locked ? Math.round(released / locked * 100) : 0) + "%";
    $("statLocked").textContent = escrow ? locked : 500;
    courtStatus();
  }

  // 3D vault depth lives in elite3d.js, driven by CSS variables so the
  // idle sway, pointer parallax and reduced motion fallback compose.

  // Scroll reveal
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach(function (el) {
    if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add("in");
    else io.observe(el);
  });

  render();
})();
