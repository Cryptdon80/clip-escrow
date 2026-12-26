# ClipEscrow writeup, Arbitrum Open House Sao Paulo

Brand funds locked first. Views prove it. Then money moves.

ClipEscrow is an escrow layer for clipping campaigns that pay per
verified view. A brand locks a campaign pool with published rules: CPM
rate, per clip cap and view floor. Clippers post knowing the money
already exists. Release needs approved view proof, at maths anyone can
recompute: verified views over 1,000 times CPM, capped per clip and by
what remains locked, zero under the view floor.

The signature mechanism is Optimistic Incremental View Settlement.
Views settle in 10,000 view tranches as readings land: each completed
tranche pays 80 percent at once, so clippers see money during the
campaign, and 20 percent sits in holdback until final proof. A
downward correction eats the holdback first, and clawback only
appears, with exact maths, when the correction cuts deeper than the
holdback. The on page walkthrough settles readings of 12k, 34k, 61k
and 80k views, then a final correction to 68k, in under 30 seconds.

The Dispute Court guards contested proof. When proof is contested,
the payout due freezes and there is no refund exit from a dispute, so
neither side can pull the money out around the other. Only a recorded
ruling moves it: release in full, reject to zero, or split the payout
due by a published percentage, with the unreleased share staying in the
pool for the next clip. Every ruling lands in the hash chained ledger
with its reason. Released plus refunded plus still held always equals
locked, and that invariant is unit tested through every ruling path.

Supporting guards: self dealing blocked, clip identity collapses
tracking parameters and link variants so one clip earns once, velocity
spikes flag for the reviewer, and illegal state moves throw with the
legal next states listed.

Proof and roadmap: 10 state escrow machine, payout maths, Dispute
Court, Optimistic Incremental View Settlement, hash chained ledger,
proof packet builder, seeded pool stress
test, solid 3D escrow vault with orbit timeline and depth parallax,
3D guard cube, light and deep navy dark
modes, 25 core tests plus theme and 3D suites. The Solidity contract in
contracts/ClipEscrow.sol mirrors the state machine guard for guard,
Dispute Court included. Roadmap for the February window: deploy to
Arbitrum Sepolia, confirm the official USDG token address from Paxos
and Arbitrum sources at deploy time, wallet signing per role, signed
platform counter readings from a view oracle, bonded reviewer flow.
USDG is issued natively on Arbitrum One by Paxos, and the Arbitrum
Solidity quickstart covers the Sepolia deployment route, chain ID
421614.
