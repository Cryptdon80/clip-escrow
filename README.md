# ClipEscrow

Brand funds locked first. Views prove it. Then money moves.

ClipEscrow is an escrow layer for clipping campaigns that pay per verified view.
A brand locks a campaign pool with published rules: CPM rate, per clip cap and
view floor. A clipper posts knowing the money already exists. The pool releases
only when a reviewer approves view proof, at maths anyone can recompute.

## Honest status

This is a pre window prototype for the Arbitrum Open House Sao Paulo online
buildathon, 8 to 28 February 2027, 100,000 USDG in prizes and grants.

- The escrow here is a simulated state machine in the browser. No smart
  contract is deployed and this build makes no on chain claim.
- No wallet signing happens. Demo wallets are addresses validated for format.
- View counts are entered by hand in the demo. Production needs a signed
  platform counter reading from a view oracle.
- `contracts/ClipEscrow.sol` is a Solidity draft that mirrors the simulator
  state for state, ready for Arbitrum Sepolia deployment inside the official
  build window. Qualifying projects must deploy on an Arbitrum chain, and
  USDG integration earns extra consideration, so the contract is USDG first.

## Run it

Open `index.html` in any browser. No build step, no dependencies, works offline.

Demo flow: connect the demo brand wallet, create and lock funds, switch to the
clipper role and submit a clip, attach view proof, switch to reviewer, approve,
release. Then try releasing again, approving under the view floor, or submitting
the same clip twice. The state machine refuses and explains why.

## Tests

```
node --test tests/core.test.js
```

11 tests cover the happy path, release before approval, double release, view
floor, cap and pool limits, self dealing, duplicate clips, dispute freeze,
velocity flags, ledger tampering and multi clip accounting.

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
- `contracts/ClipEscrow.sol`: Solidity draft mirroring the simulator.
- `tests/core.test.js`: automated tests.
- `screenshots/`: laptop and mobile captures.
- `RESEARCH.md`, `IDEAS.md`, `LESSONS.md`, `CHANGELOG.md`: working notes.
