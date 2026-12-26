// ClipEscrow core: a escrow state machine.
// Scope: escrow state machine with guard maths, chain settlement on the roadmap.
// The same states and guards are drafted in contracts/ClipEscrow.sol for
// a future Arbitrum Sepolia deployment inside the official build window.
(function (root) {
  "use strict";

  var STATES = ["DRAFT","FUNDED","CLIP_SUBMITTED","PROOF_SUBMITTED","APPROVED","RELEASED","DISPUTED","REJECTED","REFUNDED","EXPIRED"];

  // Legal transitions. Anything not listed is refused, loudly.
  var TRANSITIONS = {
    DRAFT: ["FUNDED","EXPIRED"],
    FUNDED: ["CLIP_SUBMITTED","REFUNDED","EXPIRED"],
    CLIP_SUBMITTED: ["PROOF_SUBMITTED","REJECTED","DISPUTED"],
    PROOF_SUBMITTED: ["APPROVED","REJECTED","DISPUTED"],
    APPROVED: ["RELEASED","DISPUTED"],
    RELEASED: ["CLIP_SUBMITTED","REFUNDED"], // next clip, or close and refund the rest
    // A dispute must be resolved on record. There is no direct refund
    // exit from DISPUTED, so neither side can pull disputed money out
    // while the other side is still contesting the proof.
    DISPUTED: ["APPROVED","REJECTED","RELEASED"],
    REJECTED: ["CLIP_SUBMITTED","REFUNDED"],
    REFUNDED: [],
    EXPIRED: ["REFUNDED"]
  };

  function hash(str) { // cyrb53, deterministic, for the demo ledger chain only
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }

  function isWallet(a) { return /^0x[0-9a-fA-F]{40}$/.test(String(a || "").trim()); }

  // One clip, one identity. Tracking parameters, trailing slashes, host
  // casing and the youtu.be short host all collapse to the same key, so
  // the same clip cannot earn twice under a dressed up link.
  function canonicalClipUrl(raw) {
    var url = String(raw || "").trim();
    try {
      var u = new URL(url);
      var host = u.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
      var path = u.pathname.replace(/\/+$/, "") || "/";
      var keep = [];
      u.searchParams.forEach(function (value, key) {
        if (!/^(utm_|si$|feature$|ref$|igshid$|_t$|_r$)/i.test(key)) keep.push(key + "=" + value);
      });
      if (host === "youtu.be" && path.length > 1) {
        keep = ["v=" + path.slice(1)];
        host = "youtube.com";
        path = "/watch";
      }
      return host + path.toLowerCase() + (keep.length ? "?" + keep.sort().join("&") : "");
    } catch (err) {
      return url.toLowerCase().replace(/\/+$/, "");
    }
  }
  function money(n) { return Math.round(n * 100) / 100; }

  function createEscrow(opts) {
    opts = opts || {};
    if (!isWallet(opts.brandWallet)) throw new Error("Brand wallet must be a 0x address with 40 hex characters.");
    var budget = Number(opts.budget), cpm = Number(opts.cpm);
    var cap = Number(opts.perClipCap), minViews = Number(opts.minViews || 0);
    if (!(budget > 0)) throw new Error("Budget must be above zero.");
    if (!(cpm > 0)) throw new Error("CPM rate must be above zero.");
    if (!(cap > 0)) throw new Error("Per clip cap must be above zero.");
    if (cap > budget) throw new Error("Per clip cap cannot exceed the whole budget.");
    return {
      id: "CE-" + hash(opts.brandWallet + budget + cpm + (opts.title || "")).slice(0, 8).toUpperCase(),
      title: String(opts.title || "Untitled campaign").slice(0, 80),
      brandWallet: opts.brandWallet.trim(),
      budget: money(budget), cpm: cpm, perClipCap: money(cap), minViews: minViews,
      deadlineHours: Number(opts.deadlineHours || 72),
      state: "DRAFT", locked: 0, released: 0, refunded: 0,
      clip: null, proof: null, payoutDue: 0, flags: [],
      seenClipUrls: {}, ledger: []
    };
  }

  function remaining(e) { return money(e.locked - e.released - e.refunded); }

  function log(e, event, detail) {
    var prev = e.ledger.length ? e.ledger[e.ledger.length - 1].hash : "GENESIS";
    var entry = { seq: e.ledger.length + 1, event: event, detail: detail, state: e.state, prev: prev };
    entry.hash = hash(prev + entry.seq + event + detail + e.state);
    e.ledger.push(entry);
    return entry;
  }

  function move(e, to, event, detail) {
    var legal = TRANSITIONS[e.state] || [];
    if (legal.indexOf(to) === -1) {
      throw new Error("Illegal move: " + e.state + " cannot go to " + to + ". Legal next states: " + (legal.join(", ") || "none, this escrow is closed") + ".");
    }
    e.state = to;
    return log(e, event, detail);
  }

  function fund(e) {
    move(e, "FUNDED", "FUNDS_LOCKED", e.budget.toFixed(2) + " USDG locked by " + short(e.brandWallet));
    e.locked = e.budget;
    return e;
  }

  function short(a) { return a.slice(0, 6) + "..." + a.slice(-4); }

  function submitClip(e, clip) {
    clip = clip || {};
    if (!isWallet(clip.clipperWallet)) throw new Error("Clipper wallet must be a 0x address with 40 hex characters.");
    if (clip.clipperWallet.toLowerCase() === e.brandWallet.toLowerCase()) throw new Error("Brand and clipper cannot be the same wallet. Self dealing is blocked.");
    var url = String(clip.url || "").trim();
    if (!/^https?:\/\/.+\..+/.test(url)) throw new Error("Clip link must be a real http or https URL.");
    var clipKey = canonicalClipUrl(url);
    if (e.seenClipUrls[clipKey]) throw new Error("This clip was already submitted. Tracking parameters and link variants still count as the same clip, and duplicates earn nothing twice.");
    move(e, "CLIP_SUBMITTED", "CLIP_SUBMITTED", url + " by " + short(clip.clipperWallet));
    e.seenClipUrls[clipKey] = true;
    e.clip = { url: url, clipperWallet: clip.clipperWallet.trim(), platform: String(clip.platform || "Shorts") };
    e.proof = null; e.payoutDue = 0; e.flags = [];
    return e;
  }

  // Payout maths, published so anyone can recompute it:
  // gross = verifiedViews / 1000 * cpm, then capped by perClipCap and by what is left locked.
  // Below the view floor the payout is zero, not a partial tease.
  function computePayout(e, verifiedViews) {
    var views = Number(verifiedViews);
    if (!(views >= 0)) throw new Error("Verified views cannot be negative.");
    if (views < e.minViews) return { payout: 0, reason: "Below the " + e.minViews.toLocaleString() + " view floor. No payout triggers yet." };
    var gross = views / 1000 * e.cpm;
    var capped = Math.min(gross, e.perClipCap, remaining(e));
    var reason = gross > e.perClipCap ? "Per clip cap applied." : (gross > remaining(e) ? "Remaining locked pool applied." : "Full CPM rate applied.");
    return { payout: money(capped), gross: money(gross), reason: reason };
  }

  function submitProof(e, proof) {
    proof = proof || {};
    var views = Number(proof.verifiedViews);
    var hours = Number(proof.hoursLive || 24);
    if (!(views >= 0)) throw new Error("Verified views cannot be negative.");
    if (!(hours > 0)) throw new Error("Hours live must be above zero.");
    move(e, "PROOF_SUBMITTED", "VIEW_PROOF", views.toLocaleString() + " verified views over " + hours + "h, source: " + String(proof.source || "platform counter"));
    e.proof = { verifiedViews: views, hoursLive: hours, source: String(proof.source || "platform counter") };
    e.flags = [];
    var perHour = views / hours;
    if (perHour > 250000) e.flags.push("Velocity spike: " + Math.round(perHour).toLocaleString() + " views per hour. Reviewer should check for botted traffic before approving.");
    if (views > 0 && views < e.minViews) e.flags.push("Under the view floor. Approving now would release zero.");
    var calc = computePayout(e, views);
    e.payoutDue = calc.payout;
    e.payoutReason = calc.reason;
    return e;
  }

  function approve(e, reviewerNote) {
    if ((e.state === "PROOF_SUBMITTED" || e.state === "DISPUTED") && (!e.proof || e.payoutDue <= 0)) throw new Error("Nothing to approve: no payable proof is attached. " + (e.payoutReason || "Attach view proof first, then approve."));
    move(e, "APPROVED", "PROOF_APPROVED", String(reviewerNote || "Reviewer approved the view proof."));
    return e;
  }

  function release(e) {
    if (e.state !== "APPROVED") throw new Error("Release is only possible from APPROVED. Current state is " + e.state + ".");
    if (e.payoutDue <= 0) throw new Error("Payout due is zero, so there is nothing to release.");
    if (e.payoutDue > remaining(e)) throw new Error("Payout due exceeds what is still locked.");
    var amount = e.payoutDue;
    move(e, "RELEASED", "PAYOUT_RELEASED", amount.toFixed(2) + " USDG released to " + short(e.clip.clipperWallet));
    e.released = money(e.released + amount);
    e.payoutDue = 0;
    return e;
  }

  function reject(e, reason) {
    move(e, "REJECTED", "CLIP_REJECTED", String(reason || "Rejected by reviewer."));
    e.payoutDue = 0;
    return e;
  }

  function dispute(e, reason) {
    move(e, "DISPUTED", "DISPUTE_OPENED", String(reason || "Dispute opened. Funds stay locked while it is reviewed."));
    return e;
  }

  // The Dispute Court. A dispute freezes the payout due, and only a
  // recorded resolution moves it: release in full, reject to zero, or
  // split the payout due by a published percentage. The unreleased
  // share stays in the pool for the next clip or a later refund, and
  // the money invariant holds at every step.
  function resolveDispute(e, ruling) {
    ruling = ruling || {};
    if (e.state !== "DISPUTED") throw new Error("Dispute Court only sits on a disputed escrow. Current state is " + e.state + ".");
    var outcome = String(ruling.outcome || "");
    var reason = String(ruling.reason || "Reviewer ruling recorded.").slice(0, 240);
    if (outcome === "reject") {
      move(e, "REJECTED", "DISPUTE_REJECTED", reason + " Payout due " + e.payoutDue.toFixed(2) + " USDG returns to the pool.");
      e.payoutDue = 0;
      e.flags = [];
      return { outcome: outcome, paid: 0, held: remaining(e) };
    }
    if (!e.proof || e.payoutDue <= 0) throw new Error("No payable proof is attached to this dispute, so there is nothing to release or split. Reject the clip or attach proof through a fresh submission.");
    var pct = outcome === "release" ? 100 : Number(ruling.clipperSharePct);
    if (outcome !== "release" && outcome !== "split") throw new Error("Ruling must be release, split or reject.");
    if (!(pct > 0 && pct <= 100)) throw new Error("Clipper share must be above 0 and at most 100 percent. Use reject for a zero ruling.");
    var paid = money(e.payoutDue * pct / 100);
    if (paid > remaining(e)) throw new Error("Settlement exceeds what is still locked.");
    var due = e.payoutDue;
    move(e, "RELEASED", outcome === "release" ? "DISPUTE_RELEASED" : "DISPUTE_SPLIT",
      reason + " Ruling pays " + pct + " percent of " + due.toFixed(2) + " USDG due: " + paid.toFixed(2) + " USDG to clipper " + short(e.clip.clipperWallet) + ", " + money(due - paid).toFixed(2) + " USDG stays in the pool.");
    e.released = money(e.released + paid);
    e.payoutDue = 0;
    e.flags = [];
    return { outcome: outcome, paid: paid, held: remaining(e), clipperSharePct: pct };
  }

  function refundRemaining(e) {
    if (e.state === "DISPUTED") throw new Error("Disputed funds cannot be refunded around the other side. Resolve the dispute in the Dispute Court first, then refund what remains.");
    var left = remaining(e);
    if (e.state === "DRAFT") throw new Error("Nothing was locked yet, so there is nothing to refund.");
    move(e, "REFUNDED", "REMAINDER_REFUNDED", left.toFixed(2) + " USDG refunded to brand " + short(e.brandWallet));
    e.refunded = money(e.refunded + left);
    e.payoutDue = 0;
    return e;
  }

  function expire(e) {
    move(e, "EXPIRED", "DEADLINE_PASSED", "Campaign deadline passed with funds still locked. Brand can refund the remainder.");
    return e;
  }

  function verifyLedger(e) {
    var prev = "GENESIS";
    for (var i = 0; i < e.ledger.length; i++) {
      var en = e.ledger[i];
      if (en.prev !== prev) return { ok: false, at: en.seq, reason: "Broken link to previous entry." };
      if (en.hash !== hash(en.prev + en.seq + en.event + en.detail + en.state)) return { ok: false, at: en.seq, reason: "Entry was edited after it was written." };
      prev = en.hash;
    }
    return { ok: true, entries: e.ledger.length };
  }

  function invariant(e) {
    // Locked money is always accounted for: released + refunded + still locked.
    return money(e.released + e.refunded + remaining(e)) === money(e.locked);
  }

  // Proof packet: the exact payload a view oracle signs on the roadmap.
  // Clip identity, clipper wallet, views, hours and source are bound
  // into one fingerprint, so editing any field after the packet is made
  // breaks verification. The packet format is ready for a signer.
  function proofPacket(fields) {
    fields = fields || {};
    if (!isWallet(fields.clipperWallet)) throw new Error("Clipper wallet must be a 0x address with 40 hex characters.");
    var views = Number(fields.verifiedViews), hours = Number(fields.hoursLive || 24);
    if (!(views >= 0)) throw new Error("Verified views cannot be negative.");
    if (!(hours > 0)) throw new Error("Hours live must be above zero.");
    var packet = {
      version: 1,
      clip: canonicalClipUrl(fields.clipUrl || ""),
      clipper: fields.clipperWallet.trim().toLowerCase(),
      verifiedViews: views,
      hoursLive: hours,
      source: String(fields.source || "platform counter")
    };
    if (!packet.clip) throw new Error("Clip link is required for a proof packet.");
    packet.fingerprint = hash(JSON.stringify(["ClipEscrow proof packet v1", packet.clip, packet.clipper, packet.verifiedViews, packet.hoursLive, packet.source]));
    packet.code = "CE-PROOF-" + packet.fingerprint.slice(0, 8).toUpperCase();
    packet.velocityPerHour = Math.round(views / hours);
    packet.velocityFlag = packet.velocityPerHour > 250000;
    return packet;
  }

  function verifyProofPacket(packet) {
    if (!packet || typeof packet !== "object") return { ok: false, reason: "Paste a proof packet object." };
    try {
      var rebuilt = proofPacket({
        clipUrl: "https://" + String(packet.clip || ""),
        clipperWallet: packet.clipper,
        verifiedViews: packet.verifiedViews,
        hoursLive: packet.hoursLive,
        source: packet.source
      });
      if (rebuilt.clip !== packet.clip) return { ok: false, reason: "Clip identity in the packet is not canonical." };
      if (rebuilt.fingerprint !== packet.fingerprint) return { ok: false, reason: "Fingerprint mismatch. A field in the packet was edited after it was made." };
      return { ok: true, reason: "Packet verified. Clip, wallet, views, hours and source match the fingerprint.", packet: rebuilt };
    } catch (err) {
      return { ok: false, reason: err.message };
    }
  }

  // Pool stress test. Deterministic seeded stress test: clip view counts
  // spread around a median, payouts run through the same guard maths in
  // submission order, and the pool either survives every clip or runs
  // dry. Same seed, same result, every time, so brands can compare
  // campaign terms honestly before locking.
  function stressTest(opts) {
    opts = opts || {};
    var budget = Number(opts.budget), cpm = Number(opts.cpm), cap = Number(opts.perClipCap);
    var floor = Number(opts.minViews || 0), clips = Math.floor(Number(opts.clips || 20));
    var median = Number(opts.medianViews || 40000), runs = Math.min(2000, Math.max(50, Math.floor(Number(opts.runs || 500))));
    if (!(budget > 0 && cpm > 0 && cap > 0 && clips > 0 && median > 0)) throw new Error("Stress test needs positive budget, CPM, cap, clips and median views.");
    var seed = (Number(opts.seed || 20261226) >>> 0) || 1;
    function rand() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    function viewsSample() {
      var u = Math.max(rand(), 1e-9), v = rand();
      var normal = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
      return Math.max(0, Math.round(median * Math.exp(normal * 0.85)));
    }
    var exhausted = 0, paidTotal = 0, clipsPaidTotal = 0, paidRuns = [];
    for (var r = 0; r < runs; r++) {
      var pool = { minViews: floor, cpm: cpm, perClipCap: cap, locked: budget, released: 0, refunded: 0 };
      var paidClips = 0, squeezed = false;
      for (var i = 0; i < clips; i++) {
        var calc = computePayout(pool, viewsSample());
        if (calc.payout > 0) paidClips++;
        if (calc.reason === "Remaining locked pool applied.") squeezed = true;
        pool.released = money(pool.released + calc.payout);
        if (remaining(pool) <= 0 && i < clips - 1) squeezed = true;
      }
      if (squeezed) exhausted++;
      paidTotal += pool.released;
      clipsPaidTotal += paidClips;
      paidRuns.push(pool.released);
    }
    paidRuns.sort(function (a, b) { return a - b; });
    return {
      runs: runs, clips: clips,
      exhaustionRate: Math.round(exhausted / runs * 1000) / 10,
      averagePaid: money(paidTotal / runs),
      averageClipsPaid: Math.round(clipsPaidTotal / runs * 10) / 10,
      p90Paid: paidRuns[Math.floor(runs * 0.9)],
      verdict: exhausted / runs < 0.1 ? "Pool survives this clip load in almost every run." :
        exhausted / runs < 0.5 ? "Pool runs dry in a real share of runs. Late clips get squeezed." :
        "Pool runs dry in most runs. Raise the budget, lower the cap, or plan fewer clips."
    };
  }

  // Optimistic Incremental View Settlement, the signature mechanism.
  // Clippers should not wait for a campaign to end to see money, and
  // brands should not pay in full for views that may be corrected.
  // Views settle in tranches as readings land: each completed tranche
  // pays an optimistic share at once, the rest sits in holdback until
  // final proof. A downward correction is absorbed by the holdback
  // first, so clawback only appears when the correction is deeper
  // than the holdback, and the maths shows exactly where.
  function incrementalSettlement(opts) {
    opts = opts || {};
    var budget = Number(opts.budget), cpm = Number(opts.cpm), cap = Number(opts.perClipCap);
    var floor = Number(opts.minViews || 0);
    var trancheViews = Math.max(1000, Number(opts.trancheViews || 10000));
    var optimisticPct = Number(opts.optimisticPct == null ? 80 : opts.optimisticPct);
    var readings = (opts.readings || []).map(Number);
    if (!(budget > 0 && cpm > 0 && cap > 0)) throw new Error("Settlement needs positive budget, CPM and cap.");
    if (!(optimisticPct > 0 && optimisticPct < 100)) throw new Error("Optimistic share must sit between 0 and 100 percent, so a holdback always exists.");
    if (!readings.length || readings.some(function (v) { return !(v >= 0); })) throw new Error("Settlement needs view readings at zero or above.");
    var pool = { minViews: floor, cpm: cpm, perClipCap: cap, locked: budget, released: 0, refunded: 0 };
    function earnedAt(views) { return computePayout(pool, views).payout; }
    var rows = readings.map(function (views) {
      var earned = earnedAt(views);
      var settledViews = views < floor ? 0 : Math.floor(views / trancheViews) * trancheViews;
      var trancheEarned = settledViews ? earnedAt(settledViews) : 0;
      var optimisticPaid = money(trancheEarned * optimisticPct / 100);
      return {
        views: views,
        tranches: Math.floor(settledViews / trancheViews),
        earned: earned,
        optimisticPaid: optimisticPaid,
        holdback: money(Math.max(0, earned - optimisticPaid))
      };
    });
    var last = rows[rows.length - 1];
    var finalViews = opts.finalViews == null ? last.views : Number(opts.finalViews);
    if (!(finalViews >= 0)) throw new Error("Final views cannot be negative.");
    var finalEarned = earnedAt(finalViews);
    var clawback = money(Math.max(0, last.optimisticPaid - finalEarned));
    var finalRelease = money(Math.max(0, finalEarned - last.optimisticPaid));
    return {
      rows: rows,
      trancheViews: trancheViews,
      optimisticPct: optimisticPct,
      finalViews: finalViews,
      finalEarned: finalEarned,
      paidEarly: last.optimisticPaid,
      holdbackAtLastReading: last.holdback,
      finalRelease: finalRelease,
      clawback: clawback,
      verdict: clawback > 0
        ? "Correction cuts deeper than the holdback. Clawback of " + clawback.toFixed(2) + " USDG is due, shown before anyone argues about it."
        : finalViews < last.views
          ? "Downward correction absorbed by the holdback. Final release " + finalRelease.toFixed(2) + " USDG, no clawback."
          : "Final proof lands. Holdback releases " + finalRelease.toFixed(2) + " USDG on top of " + last.optimisticPaid.toFixed(2) + " USDG already paid early."
    };
  }

  var api = { STATES: STATES, TRANSITIONS: TRANSITIONS, createEscrow: createEscrow, fund: fund,
    submitClip: submitClip, submitProof: submitProof, computePayout: computePayout, approve: approve, resolveDispute: resolveDispute, canonicalClipUrl: canonicalClipUrl,
    release: release, reject: reject, dispute: dispute, refundRemaining: refundRemaining, expire: expire,
    verifyLedger: verifyLedger, invariant: invariant, proofPacket: proofPacket, incrementalSettlement: incrementalSettlement, verifyProofPacket: verifyProofPacket, stressTest: stressTest, remaining: remaining, isWallet: isWallet, short: short, hash: hash };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ClipEscrowCore = api;
})(typeof window !== "undefined" ? window : globalThis);
