# Research notes, 2026-12-23

## The event

- Arbitrum Open House Sao Paulo online buildathon runs 8 to 28 February 2027,
  with 100,000 USDG across overall prizes, a Promising Products track and
  milestone grants. Source: Arbitrum Foundation blog and HackQuest listing.
- Qualifying projects must deploy on an Arbitrum chain such as Arbitrum
  Sepolia, Arbitrum One or Robinhood Chain, in Solidity or Rust with Stylus.
- Judging: smart contract quality, product market fit, innovation and
  creativity, real problem solving. Terms add technical implementation, use
  of Arbitrum technology and presentation quality.
- USDG integration earns extra consideration. Prizes are milestone based and
  paid in USDG, with a grant agreement at claim stage. Confirm KYC and
  exclusivity terms before accepting anything.
- At least one overall prize is reserved for a Robinhood Chain project and at
  least one for an Arbitrum project.
- Sources: blog.arbitrum.foundation Open House announcement,
  openhouse.arbitrum.io, hackquest.io Arbitrum Open House listing.

## The market problem

- Per view clipping is an established market. Published 2026 data puts common
  rates near 1.00 to 1.50 USD per 1,000 verified views, with per clip caps,
  view floors and fixed pools deciding what actually lands.
- Pool depletion is a leading way clippers lose earned money: the budget
  empties and late verified clips receive nothing.
- Existing implementations are single custodial intermediaries that hold
  funds, read measurements, apply undisclosed acceptance rules and report an
  unauditable total. That sentence is the whole pitch for escrow plus a
  public ledger.
- Escrow already appears in agency practice as an optional trust layer, with
  release on confirmed delivery. ClipEscrow makes it the default and the
  release rule mechanical.
- Sources: tryearnable.com clipping payment calculation guide, Hashflix
  settlement protocol draft, OCRO Media FAQ.

## Design consequences

- Wallet first, USDG denominated, contract draft included from day one.
- Published payout formula and remaining pool visible before a clipper posts.
- Velocity flag instead of fake view verification claims.
- Dispute, rejection and refund as first class states, not error pages.
