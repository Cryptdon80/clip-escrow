// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ClipEscrow
/// @notice Brand funds lock in USDG on an Arbitrum chain and release to a
/// clipper only after a reviewer approves view proof. This contract
/// mirrors the state machine in ../core.js state for state, so the core
/// tests describe the contract behaviour guard for guard.
/// @dev Roadmap: Arbitrum Open House build window, 8 to 28 Feb 2027.
/// Deploy target is Arbitrum Sepolia first, with the official USDG token
/// address confirmed from Paxos and Arbitrum docs at build time.

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

contract ClipEscrow {
    enum State { Draft, Funded, ClipSubmitted, ProofSubmitted, Approved, Released, Disputed, Rejected, Refunded, Expired }

    struct Campaign {
        address brand;
        address clipper;
        address reviewer;
        uint256 budget;        // total locked, USDG smallest unit
        uint256 cpm;           // USDG per 1,000 verified views, scaled by 1e6
        uint256 perClipCap;
        uint256 minViews;
        uint256 released;
        uint256 refunded;
        uint256 payoutDue;
        uint256 verifiedViews;
        bytes32 clipHash;
        State state;
    }

    IERC20 public immutable usdg;
    uint256 public nextId;
    mapping(uint256 => Campaign) public campaigns;
    mapping(uint256 => mapping(bytes32 => bool)) public seenClips;

    event FundsLocked(uint256 indexed id, address brand, uint256 budget);
    event ClipSubmitted(uint256 indexed id, address clipper, bytes32 clipHash);
    event ViewProof(uint256 indexed id, uint256 verifiedViews, uint256 payoutDue);
    event ProofApproved(uint256 indexed id);
    event PayoutReleased(uint256 indexed id, address clipper, uint256 amount);
    event DisputeOpened(uint256 indexed id);
    event DisputeRuled(uint256 indexed id, uint256 clipperSharePct, uint256 paid);
    event ClipRejected(uint256 indexed id);
    event RemainderRefunded(uint256 indexed id, uint256 amount);

    error IllegalMove(State from, State to);
    error SelfDealing();
    error DuplicateClip();
    error NothingDue();
    error NotReviewer();
    error NotBrand();

    constructor(address usdgToken) {
        usdg = IERC20(usdgToken);
    }

    function remaining(Campaign storage c) internal view returns (uint256) {
        return c.budget - c.released - c.refunded;
    }

    function createAndFund(uint256 budget, uint256 cpm, uint256 perClipCap, uint256 minViews, address reviewer)
        external returns (uint256 id)
    {
        require(budget > 0 && cpm > 0 && perClipCap > 0, "rules must be positive");
        require(perClipCap <= budget, "cap cannot exceed budget");
        id = ++nextId;
        Campaign storage c = campaigns[id];
        c.brand = msg.sender;
        c.reviewer = reviewer;
        c.budget = budget;
        c.cpm = cpm;
        c.perClipCap = perClipCap;
        c.minViews = minViews;
        c.state = State.Funded;
        require(usdg.transferFrom(msg.sender, address(this), budget), "USDG lock failed");
        emit FundsLocked(id, msg.sender, budget);
    }

    function submitClip(uint256 id, bytes32 clipHash) external {
        Campaign storage c = campaigns[id];
        if (c.state != State.Funded && c.state != State.Released && c.state != State.Rejected) {
            revert IllegalMove(c.state, State.ClipSubmitted);
        }
        if (msg.sender == c.brand) revert SelfDealing();
        if (seenClips[id][clipHash]) revert DuplicateClip();
        seenClips[id][clipHash] = true;
        c.clipper = msg.sender;
        c.clipHash = clipHash;
        c.verifiedViews = 0;
        c.payoutDue = 0;
        c.state = State.ClipSubmitted;
        emit ClipSubmitted(id, msg.sender, clipHash);
    }

    /// @dev Roadmap: views arrive with an oracle signature over
    /// (id, clipHash, views, observedAt). The signature check belongs
    /// here, before any payout maths runs.
    function submitProof(uint256 id, uint256 verifiedViews) external {
        Campaign storage c = campaigns[id];
        if (c.state != State.ClipSubmitted) revert IllegalMove(c.state, State.ProofSubmitted);
        require(msg.sender == c.clipper, "only the clipper submits proof");
        c.verifiedViews = verifiedViews;
        c.payoutDue = computePayout(c, verifiedViews);
        c.state = State.ProofSubmitted;
        emit ViewProof(id, verifiedViews, c.payoutDue);
    }

    function computePayout(Campaign storage c, uint256 verifiedViews) internal view returns (uint256) {
        if (verifiedViews < c.minViews) return 0;
        uint256 gross = (verifiedViews * c.cpm) / 1000 / 1e6;
        uint256 capped = gross > c.perClipCap ? c.perClipCap : gross;
        uint256 left = remaining(c);
        return capped > left ? left : capped;
    }

    function approve(uint256 id) external {
        Campaign storage c = campaigns[id];
        if (msg.sender != c.reviewer) revert NotReviewer();
        if (c.state != State.ProofSubmitted && c.state != State.Disputed) revert IllegalMove(c.state, State.Approved);
        if (c.payoutDue == 0) revert NothingDue();
        c.state = State.Approved;
        emit ProofApproved(id);
    }

    function release(uint256 id) external {
        Campaign storage c = campaigns[id];
        if (c.state != State.Approved) revert IllegalMove(c.state, State.Released);
        uint256 amount = c.payoutDue;
        if (amount == 0 || amount > remaining(c)) revert NothingDue();
        c.payoutDue = 0;
        c.released += amount;
        c.state = State.Released;
        require(usdg.transfer(c.clipper, amount), "USDG release failed");
        emit PayoutReleased(id, c.clipper, amount);
    }

    function dispute(uint256 id) external {
        Campaign storage c = campaigns[id];
        require(msg.sender == c.brand || msg.sender == c.clipper || msg.sender == c.reviewer, "parties only");
        if (c.state != State.ClipSubmitted && c.state != State.ProofSubmitted && c.state != State.Approved) {
            revert IllegalMove(c.state, State.Disputed);
        }
        c.state = State.Disputed;
        emit DisputeOpened(id);
    }

    /// @notice The Dispute Court. Only the reviewer rules on a dispute:
    /// 100 pays the payout due in full, 0 rejects it back to the pool,
    /// anything between splits it. The unreleased share stays locked.
    function resolveDispute(uint256 id, uint256 clipperSharePct) external {
        Campaign storage c = campaigns[id];
        if (msg.sender != c.reviewer) revert NotReviewer();
        if (c.state != State.Disputed) revert IllegalMove(c.state, State.Released);
        require(clipperSharePct <= 100, "share above 100 percent");
        if (clipperSharePct == 0) {
            c.payoutDue = 0;
            c.state = State.Rejected;
            emit DisputeRuled(id, 0, 0);
            return;
        }
        if (c.payoutDue == 0) revert NothingDue();
        uint256 paid = (c.payoutDue * clipperSharePct) / 100;
        if (paid > remaining(c)) revert NothingDue();
        c.payoutDue = 0;
        c.released += paid;
        c.state = State.Released;
        require(usdg.transfer(c.clipper, paid), "USDG settlement failed");
        emit DisputeRuled(id, clipperSharePct, paid);
    }

    function reject(uint256 id) external {
        Campaign storage c = campaigns[id];
        if (msg.sender != c.reviewer) revert NotReviewer();
        if (c.state != State.ClipSubmitted && c.state != State.ProofSubmitted && c.state != State.Disputed) {
            revert IllegalMove(c.state, State.Rejected);
        }
        c.payoutDue = 0;
        c.state = State.Rejected;
        emit ClipRejected(id);
    }

    function refundRemaining(uint256 id) external {
        Campaign storage c = campaigns[id];
        if (msg.sender != c.brand) revert NotBrand();
        // No refund exit from a dispute, and no refund while a clip or
        // proof is live. Resolve first, then refund what remains.
        if (c.state != State.Funded && c.state != State.Released && c.state != State.Rejected && c.state != State.Expired) {
            revert IllegalMove(c.state, State.Refunded);
        }
        uint256 left = remaining(c);
        c.refunded += left;
        c.payoutDue = 0;
        c.state = State.Refunded;
        if (left > 0) require(usdg.transfer(c.brand, left), "USDG refund failed");
        emit RemainderRefunded(id, left);
    }
}
