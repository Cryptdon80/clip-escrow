const test = require("node:test");
const assert = require("node:assert");
const C = require("../core.js");

const BRAND = "0x1111111111111111111111111111111111111111";
const CLIPPER = "0x2222222222222222222222222222222222222222";

function funded() {
  const e = C.createEscrow({ title: "Sneaker drop clips", brandWallet: BRAND, budget: 500, cpm: 1.5, perClipCap: 120, minViews: 10000 });
  C.fund(e);
  return e;
}
function approved(views) {
  const e = funded();
  C.submitClip(e, { clipperWallet: CLIPPER, url: "https://youtube.com/shorts/abc123", platform: "Shorts" });
  C.submitProof(e, { verifiedViews: views, hoursLive: 48, source: "platform counter" });
  C.approve(e);
  return e;
}

test("happy path: lock, clip, proof, approve, release", () => {
  const e = approved(80000); // 80k views at 1.50 CPM = 120, exactly the cap
  assert.equal(e.payoutDue, 120);
  C.release(e);
  assert.equal(e.state, "RELEASED");
  assert.equal(e.released, 120);
  assert.equal(C.remaining(e), 380);
  assert.ok(C.invariant(e));
  assert.ok(C.verifyLedger(e).ok);
});

test("release before approval is refused", () => {
  const e = funded();
  C.submitClip(e, { clipperWallet: CLIPPER, url: "https://tiktok.com/@a/video/1" });
  assert.throws(() => C.release(e), /only possible from APPROVED/);
  C.submitProof(e, { verifiedViews: 50000, hoursLive: 24 });
  assert.throws(() => C.release(e), /only possible from APPROVED/);
});

test("double release is refused", () => {
  const e = approved(50000);
  C.release(e);
  assert.throws(() => C.release(e), /only possible from APPROVED/);
  assert.equal(e.released, 75);
});

test("below the view floor pays zero and cannot be approved", () => {
  const e = funded();
  C.submitClip(e, { clipperWallet: CLIPPER, url: "https://youtube.com/shorts/low" });
  C.submitProof(e, { verifiedViews: 9000, hoursLive: 24 });
  assert.equal(e.payoutDue, 0);
  assert.throws(() => C.approve(e), /no payable proof/);
});

test("per clip cap and remaining pool both bind", () => {
  const e = funded();
  assert.equal(C.computePayout(e, 1000000).payout, 120); // cap binds
  const small = C.createEscrow({ brandWallet: BRAND, budget: 40, cpm: 2, perClipCap: 40, minViews: 0 });
  C.fund(small);
  assert.equal(C.computePayout(small, 100000).payout, 40); // pool binds
});

test("self dealing and duplicate clips are blocked", () => {
  const e = funded();
  assert.throws(() => C.submitClip(e, { clipperWallet: BRAND, url: "https://youtube.com/shorts/x" }), /same wallet/);
  C.submitClip(e, { clipperWallet: CLIPPER, url: "https://youtube.com/shorts/x" });
  C.submitProof(e, { verifiedViews: 20000, hoursLive: 24 });
  C.reject(e, "Off brief");
  assert.throws(() => C.submitClip(e, { clipperWallet: CLIPPER, url: "https://youtube.com/shorts/x" }), /already submitted/);
});

test("bad wallets and bad budgets are refused", () => {
  assert.throws(() => C.createEscrow({ brandWallet: "not-a-wallet", budget: 100, cpm: 1, perClipCap: 10 }), /0x address/);
  assert.throws(() => C.createEscrow({ brandWallet: BRAND, budget: 0, cpm: 1, perClipCap: 10 }), /above zero/);
  assert.throws(() => C.createEscrow({ brandWallet: BRAND, budget: 50, cpm: 1, perClipCap: 60 }), /cannot exceed/);
});

test("dispute freezes release and refund until a ruling lands", () => {
  const e = approved(50000); // payout due 75
  C.dispute(e, "Views look botted");
  assert.throws(() => C.release(e), /only possible from APPROVED/);
  assert.throws(() => C.refundRemaining(e), /Dispute Court/);
  C.resolveDispute(e, { outcome: "reject", reason: "Traffic did not verify." });
  C.refundRemaining(e);
  assert.equal(e.state, "REFUNDED");
  assert.equal(e.refunded, 500);
  assert.ok(C.invariant(e));
});

test("velocity spike is flagged for the reviewer", () => {
  const e = funded();
  C.submitClip(e, { clipperWallet: CLIPPER, url: "https://youtube.com/shorts/spike" });
  C.submitProof(e, { verifiedViews: 900000, hoursLive: 2 });
  assert.ok(e.flags.some((f) => /Velocity spike/.test(f)));
});

test("ledger tampering is detected", () => {
  const e = approved(50000);
  C.release(e);
  assert.ok(C.verifyLedger(e).ok);
  e.ledger[1].detail = "edited after the fact";
  assert.equal(C.verifyLedger(e).ok, false);
});

test("second clip can earn from what is left, then refund closes clean", () => {
  const e = approved(80000);
  C.release(e); // 120 out, 380 left
  C.submitClip(e, { clipperWallet: CLIPPER, url: "https://youtube.com/shorts/second" });
  C.submitProof(e, { verifiedViews: 40000, hoursLive: 24 });
  C.approve(e);
  C.release(e); // 60 more
  assert.equal(e.released, 180);
  C.refundRemaining(e);
  assert.equal(e.refunded, 320);
  assert.ok(C.invariant(e));
  assert.throws(() => C.fund(e), /Illegal move/);
});

function disputed(views) {
  const e = funded();
  C.submitClip(e, { clipperWallet: CLIPPER, url: "https://youtube.com/shorts/contested01", platform: "Shorts" });
  C.submitProof(e, { verifiedViews: views || 80000, hoursLive: 48, source: "platform counter" });
  C.dispute(e, "Brand contests part of the traffic window.");
  return e;
}

test("dispute court: no refund escape from a dispute", () => {
  const e = disputed();
  assert.throws(() => C.refundRemaining(e), /Dispute Court/);
  assert.equal(e.state, "DISPUTED");
  assert.ok(C.invariant(e));
});

test("dispute court: split ruling pays the share and keeps the rest held", () => {
  const e = disputed(); // payout due 120 at the cap
  const ruling = C.resolveDispute(e, { outcome: "split", clipperSharePct: 60, reason: "Traffic window partly unverifiable." });
  assert.equal(ruling.paid, 72);
  assert.equal(ruling.held, 428);
  assert.equal(e.state, "RELEASED");
  assert.ok(C.invariant(e));
  assert.ok(C.verifyLedger(e).ok);
  C.refundRemaining(e);
  assert.equal(e.refunded, 428);
  assert.ok(C.invariant(e));
});

test("dispute court: release in full and reject to zero", () => {
  const a = disputed();
  assert.equal(C.resolveDispute(a, { outcome: "release" }).paid, 120);
  const b = disputed();
  const ruling = C.resolveDispute(b, { outcome: "reject", reason: "Proof does not match the counter." });
  assert.equal(ruling.paid, 0);
  assert.equal(b.state, "REJECTED");
  assert.equal(C.remaining(b), 500);
  assert.ok(C.invariant(b));
});

test("dispute court: rulings are guarded", () => {
  const e = funded();
  assert.throws(() => C.resolveDispute(e, { outcome: "release" }), /only sits on a disputed/);
  const d = disputed();
  assert.throws(() => C.resolveDispute(d, { outcome: "split", clipperSharePct: 0 }), /above 0/);
  assert.throws(() => C.resolveDispute(d, { outcome: "split", clipperSharePct: 140 }), /at most 100/);
  assert.throws(() => C.resolveDispute(d, { outcome: "whatever" }), /release, split or reject/);
  assert.equal(d.state, "DISPUTED");
});

test("clip identity collapses tracking parameters and link variants", () => {
  const e = funded();
  C.submitClip(e, { clipperWallet: CLIPPER, url: "https://youtube.com/shorts/abc01?utm_source=share", platform: "Shorts" });
  C.submitProof(e, { verifiedViews: 80000, hoursLive: 48 });
  C.approve(e); C.release(e);
  assert.throws(
    () => C.submitClip(e, { clipperWallet: CLIPPER, url: "https://www.youtube.com/shorts/abc01/", platform: "Shorts" }),
    /already submitted/
  );
  assert.equal(C.canonicalClipUrl("https://youtu.be/xyz9?si=abc"), C.canonicalClipUrl("https://youtube.com/watch?v=xyz9&utm_medium=x"));
});

test("approving a dispute with no payable proof is refused, not stuck", () => {
  const e = funded();
  C.submitClip(e, { clipperWallet: CLIPPER, url: "https://youtube.com/shorts/noproof1", platform: "Shorts" });
  C.dispute(e, "Opened before proof.");
  assert.throws(() => C.approve(e), /no payable proof/);
  assert.equal(C.resolveDispute(e, { outcome: "reject" }).paid, 0);
});

test("proof packet binds clip, wallet, views, hours and source", () => {
  const p = C.proofPacket({ clipUrl: "https://youtube.com/shorts/abc01?utm_source=x", clipperWallet: CLIPPER, verifiedViews: 80000, hoursLive: 48 });
  assert.equal(p.clip, "youtube.com/shorts/abc01");
  assert.match(p.code, /^CE-PROOF-[0-9A-F]{8}$/);
  assert.equal(C.verifyProofPacket(p).ok, true);
  assert.equal(C.verifyProofPacket({ ...p, verifiedViews: 130000 }).ok, false);
  assert.equal(C.verifyProofPacket({ ...p, clipper: BRAND }).ok, false);
});

test("proof packet flags velocity spikes", () => {
  const p = C.proofPacket({ clipUrl: "https://youtube.com/shorts/spike1", clipperWallet: CLIPPER, verifiedViews: 900000, hoursLive: 2 });
  assert.equal(p.velocityFlag, true);
});

test("stress test is deterministic and separates safe pools from dry ones", () => {
  const opts = { budget: 500, cpm: 1.5, perClipCap: 120, minViews: 10000, clips: 20, medianViews: 40000 };
  const a = C.stressTest(opts);
  const b = C.stressTest(opts);
  assert.deepEqual(a, b);
  assert.equal(a.exhaustionRate, 100);
  const safe = C.stressTest({ ...opts, budget: 5000 });
  assert.equal(safe.exhaustionRate, 0);
  assert.ok(safe.averagePaid > 0 && safe.averagePaid < 5000);
});

test("stress test refuses nonsense terms", () => {
  assert.throws(() => C.stressTest({ budget: 0, cpm: 1.5, perClipCap: 120, clips: 5, medianViews: 1000 }), /positive/);
});

test("optimistic incremental settlement pays tranches early with holdback", () => {
  const r = C.incrementalSettlement({ budget: 500, cpm: 1.5, perClipCap: 120, minViews: 10000, readings: [12000, 34000, 61000, 80000], finalViews: 80000 });
  assert.deepEqual(r.rows.map(x => x.optimisticPaid), [12, 36, 72, 96]);
  assert.equal(r.holdbackAtLastReading, 24);
  assert.equal(r.finalRelease, 24);
  assert.equal(r.clawback, 0);
});

test("downward correction is absorbed by the holdback first", () => {
  const r = C.incrementalSettlement({ budget: 500, cpm: 1.5, perClipCap: 120, minViews: 10000, readings: [80000], finalViews: 68000 });
  assert.equal(r.finalEarned, 102);
  assert.equal(r.finalRelease, 6);
  assert.equal(r.clawback, 0);
  assert.match(r.verdict, /absorbed by the holdback/);
});

test("deep correction shows exact clawback beyond the holdback", () => {
  const r = C.incrementalSettlement({ budget: 500, cpm: 1.5, perClipCap: 120, minViews: 10000, readings: [80000], finalViews: 30000 });
  assert.equal(r.clawback, 51);
  assert.equal(r.finalRelease, 0);
});

test("incremental settlement guards its terms", () => {
  assert.throws(() => C.incrementalSettlement({ budget: 500, cpm: 1.5, perClipCap: 120, readings: [1000], optimisticPct: 100 }), /holdback/);
  assert.throws(() => C.incrementalSettlement({ budget: 500, cpm: 1.5, perClipCap: 120, readings: [] }), /readings/);
  const under = C.incrementalSettlement({ budget: 500, cpm: 1.5, perClipCap: 120, minViews: 10000, readings: [5000], finalViews: 5000 });
  assert.equal(under.paidEarly, 0);
});
