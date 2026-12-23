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
  assert.throws(() => C.approve(e), /payout due is zero/);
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

test("dispute freezes release, refund returns the remainder", () => {
  const e = approved(50000);
  C.dispute(e, "Views look botted");
  assert.throws(() => C.release(e), /only possible from APPROVED/);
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
