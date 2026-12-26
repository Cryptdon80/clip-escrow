# ClipEscrow

Brand funds locked first. Views prove it. Then money moves.

ClipEscrow is an escrow layer for clipping campaigns that pay per verified view.
A brand locks a campaign pool with published rules: CPM rate, per clip cap and
view floor. A clipper posts knowing the money already exists. The pool releases
only when a reviewer approves view proof, at maths anyone can recompute.

## Status

Build for the Arbitrum Open House Sao Paulo online
buildathon, 8 to 28 February 2027, 100,000 USDG in prizes and grants.

- Proof today: guarded escrow state machine, payout maths, hash chained
  ledger and 3D guard cube, all running in the browser.
- Roadmap: wallet signing for every role, signed platform counter readings
  from a view oracle, and chain deployment in the build window.
- `contracts/ClipEscrow.sol` mirrors the interactive build
  state for state, ready for Arbitrum Sepolia deployment inside the official
  build window. Qualifying projects must deploy on an Arbitrum chain, and
  USDG integration earns extra consideration, so the contract is USDG first.

## Run it

Open `index.html` in any browser. No build step, no dependencies, works offline.

Demo flow: connect the demo brand wallet, create and lock funds, switch to the
clipper role and submit a clip, attach view proof, switch to reviewer, approve,
release. Then open the Dispute Court: run the contested clip, watch the refund
escape get refused, and deliver a split ruling.

## Tests

```
node --test tests/core.test.js
```

25 core tests cover the happy path, release before approval, double release,
view floor, cap and pool limits, self dealing, duplicate clips and link
variants, dispute freeze, Dispute Court rulings, velocity flags, ledger
tampering and multi clip accounting. Theme, 3D and super tool suites run
alongside.

## How the core works

- 10 states: DRAFT, FUNDED, CLIP_SUBMITTED, PROOF_SUBMITTED, APPROVED,
  RELEASED, DISPUTED, REJECTED, REFUNDED, EXPIRED. Illegal moves throw with
  the legal next states listed.
- Payout equals verified views over 1,000 times CPM, capped by the per clip
  cap and by what remains locked. Below the view floor the payout is zero.
- Velocity spikes over 250,000 views per hour flag the proof for the reviewer.
- Every event lands in an append only hash chained ledger. Edit history and
  verification fails.
- Money invariant: released plus refunded plus still held always equals locked.
- Optimistic Incremental View Settlement, the signature mechanism:
  views settle in 10,000 view tranches as readings land, 80 percent
  paid at once, 20 percent holdback until final proof, downward
  corrections absorbed by the holdback first with exact clawback
  maths when a correction cuts deeper.
- The Dispute Court: disputed money has no refund exit. Only a recorded
  ruling moves it, release in full, reject to zero, or split the payout
  due by a published percentage with the rest staying in the pool.
- Clip identity collapses tracking parameters, trailing slashes, host
  variants and the youtu.be short host, so one clip earns once.
- Proof packet builder: clip, wallet, views, hours and source bound
  into one fingerprint, the exact payload a view oracle signs on the
  roadmap. Edited packets fail verification.
- Pool stress test: seeded stress test of clip view counts paid in
  submission order through the same guard maths, with exhaustion rate.
- Solid 3D escrow vault on the first screen: extruded side and top
  faces, clip timeline orbit ring, turning dial, layered proof chips,
  reflective floor, pointer depth parallax. Animations pause offscreen
  and on hidden tabs, and reduced motion keeps the solid scene still.

## February build order

1. Deploy the contract to Arbitrum Sepolia, confirm the official USDG token
   address from Paxos and Arbitrum docs at build time, never guess it.
2. Wire wallet connect and real signing, brand and clipper as separate wallets.
3. View oracle: signed platform counter readings anchored at observation time.
4. Bonded reviewer flow and dispute window, then a public campaign page.
5. Demo video, submission writeup, milestone plan for the grant track.

## Files

- `index.html`, `styles.css`, `app.js`: the product surface, 3D vault included.
- `core.js`: the escrow state machine, pure and testable.
- `contracts/ClipEscrow.sol`: Solidity contract mirroring the interactive build, Dispute Court included.
- `tests/core.test.js`: automated tests.
- `screenshots/`: laptop and mobile captures.
- `RESEARCH.md`, `IDEAS.md`, `LESSONS.md`, `CHANGELOG.md`: working notes.
