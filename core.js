// ClipEscrow core: a simulated escrow state machine.
// Honest scope: no chain, no wallet signing, no real funds move here.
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
    DISPUTED: ["APPROVED","REJECTED","REFUNDED"],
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
    move(e, "FUNDED", "FUNDS_LOCKED", e.budget.toFixed(2) + " USDG simulated lock from " + short(e.brandWallet));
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
    if (e.seenClipUrls[url]) throw new Error("This exact clip link was already submitted. Duplicate clips earn nothing twice.");
    move(e, "CLIP_SUBMITTED", "CLIP_SUBMITTED", url + " by " + short(clip.clipperWallet));
    e.seenClipUrls[url] = true;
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
    if (e.state === "PROOF_SUBMITTED" && e.payoutDue <= 0) throw new Error("Nothing to approve: payout due is zero. " + (e.payoutReason || ""));
    move(e, "APPROVED", "PROOF_APPROVED", String(reviewerNote || "Reviewer approved the view proof."));
    return e;
  }

  function release(e) {
    if (e.state !== "APPROVED") throw new Error("Release is only possible from APPROVED. Current state is " + e.state + ".");
    if (e.payoutDue <= 0) throw new Error("Payout due is zero, so there is nothing to release.");
    if (e.payoutDue > remaining(e)) throw new Error("Payout due exceeds what is still locked.");
    var amount = e.payoutDue;
    move(e, "RELEASED", "PAYOUT_RELEASED", amount.toFixed(2) + " USDG simulated release to " + short(e.clip.clipperWallet));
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

  function refundRemaining(e) {
    var left = remaining(e);
    if (e.state === "DRAFT") throw new Error("Nothing was locked yet, so there is nothing to refund.");
    move(e, "REFUNDED", "REMAINDER_REFUNDED", left.toFixed(2) + " USDG simulated refund to brand " + short(e.brandWallet));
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

  var api = { STATES: STATES, TRANSITIONS: TRANSITIONS, createEscrow: createEscrow, fund: fund,
    submitClip: submitClip, submitProof: submitProof, computePayout: computePayout, approve: approve,
    release: release, reject: reject, dispute: dispute, refundRemaining: refundRemaining, expire: expire,
    verifyLedger: verifyLedger, invariant: invariant, remaining: remaining, isWallet: isWallet, short: short, hash: hash };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ClipEscrowCore = api;
})(typeof window !== "undefined" ? window : globalThis);
