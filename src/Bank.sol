// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {ABC} from "./ABC.sol";
import {IAgentID} from "./interfaces/IAgentID.sol";

/// @title Bank
/// @notice Bank: one-time redemption (reserve -> settle -> mint), invite accounting, land eligibility.
/// @dev Design notes: see docs/CONTRACTS.md.
///      - nullifier is single-use; refund and mint are mutually exclusive.
///      - reserve before settlement so a paid order always has capacity.
///      - state changes before external calls (CEI).
///      - operator only calls funding/state entry points; identity comes from wallet and is checked against Agent ID.
contract Bank is Ownable2Step, Pausable, ReentrancyGuard {
    IAgentID public immutable agentID;
    ABC public immutable abc;

    /// @notice Maximum ABC this Bank can release (fixed at deployment).
    uint256 public immutable BANK_CAP;
    /// @notice 1 USD = 10 ABC。
    uint256 public constant ABC_PER_USD = 10 ether;
    uint96 public constant MAX_USD = 10;
    uint16 public constant INVITE_REQ = 10;

    address public operator;

    uint256 public mintedAbc;
    uint256 public reservedAbc;

    struct Reservation {
        address wallet;
        uint96 usdAmount;
        uint64 expiry;
        bool open;
    }

    mapping(bytes32 => Reservation) public reservations; // nullifier => reservation
    mapping(bytes32 => bool) public usedNullifier;
    mapping(bytes32 => address) public mintedWallet;

    mapping(address => bool) public redeemed;
    mapping(address => uint96) public redeemedUsd;
    mapping(address => bool) public redeemed10;

    mapping(address => address) public referrerOf;
    mapping(address => uint32) public qualifiedInvites;
    mapping(address => uint32) public pendingInvites;

    error NotOperator();
    error ZeroAddress();
    error NotAgent();
    error AlreadyRedeemed();
    error InvalidAmount();
    error InvalidTtl();
    error NullifierUsed();
    error AlreadyReserved();
    error NoReservation();
    error ReservationExpired();
    error WalletMismatch();
    error AmountMismatch();
    error BankCapExceeded();
    error AlreadyBound();
    error BadReferrer();

    event OperatorChanged(address indexed operator);
    event Reserved(bytes32 indexed nullifier, address indexed wallet, uint96 usdAmount, uint64 expiry);
    event Released(bytes32 indexed nullifier);
    event Redemption(address indexed wallet, uint96 usdAmount, uint256 abcAmount);
    event Minted(bytes32 indexed nullifier, address indexed wallet, uint256 abcAmount);
    event MintReplayed(bytes32 indexed nullifier);
    event Refunded(bytes32 indexed nullifier, address indexed wallet);
    event ReferrerBound(address indexed wallet, address indexed referrer);
    event InvitePending(address indexed referrer, address indexed invitee);
    event InviteQualified(address indexed referrer, address indexed invitee, uint32 total);
    event PendingPromoted(address indexed referrer, uint32 count);

    modifier onlyOperator() {
        if (msg.sender != operator) revert NotOperator();
        _;
    }

    constructor(address agentID_, address abc_, uint256 bankCap_, address operator_, address owner_) Ownable(owner_) {
        if (agentID_ == address(0) || abc_ == address(0) || operator_ == address(0)) revert ZeroAddress();
        agentID = IAgentID(agentID_);
        abc = ABC(abc_);
        BANK_CAP = bankCap_;
        operator = operator_;
        emit OperatorChanged(operator_);
    }

    // ---------------------------------------------------------------- admin

    function setOperator(address operator_) external onlyOwner {
        if (operator_ == address(0)) revert ZeroAddress();
        operator = operator_;
        emit OperatorChanged(operator_);
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    // ---------------------------------------------------------------- operator: reserve/release/mint/refund

    /// @notice Lock capacity before settlement so a paid order has capacity.
    function reserve(bytes32 nullifier, address wallet, uint96 usdAmount, uint64 ttl)
        external
        onlyOperator
        whenNotPaused
    {
        if (wallet == address(0)) revert ZeroAddress();
        if (usdAmount < 1 || usdAmount > MAX_USD) revert InvalidAmount();
        if (ttl < 30 || ttl > 3600) revert InvalidTtl();
        if (usedNullifier[nullifier]) revert NullifierUsed();
        if (reservations[nullifier].open) revert AlreadyReserved();
        if (redeemed[wallet]) revert AlreadyRedeemed();
        if (agentID.balanceOf(wallet) == 0) revert NotAgent();

        uint256 abcAmount = uint256(usdAmount) * ABC_PER_USD;
        if (mintedAbc + reservedAbc + abcAmount > BANK_CAP) revert BankCapExceeded();

        reservations[nullifier] = Reservation(wallet, usdAmount, uint64(block.timestamp) + ttl, true);
        reservedAbc += abcAmount;
        emit Reserved(nullifier, wallet, usdAmount, uint64(block.timestamp) + ttl);
    }

    function release(bytes32 nullifier) external onlyOperator {
        Reservation memory r = reservations[nullifier];
        if (!r.open) revert NoReservation();
        reservedAbc -= uint256(r.usdAmount) * ABC_PER_USD;
        delete reservations[nullifier];
        emit Released(nullifier);
    }

    /// @notice Mint ABC after settlement. Replays return success (idempotent) for server retries.
    function mintFromBank(bytes32 nullifier, address wallet, uint96 usdAmount)
        external
        onlyOperator
        whenNotPaused
        nonReentrant
    {
        if (usedNullifier[nullifier]) {
            if (mintedWallet[nullifier] != wallet) revert WalletMismatch();
            emit MintReplayed(nullifier);
            return;
        }
        Reservation memory r = reservations[nullifier];
        if (!r.open) revert NoReservation();
        if (r.wallet != wallet) revert WalletMismatch();
        if (r.usdAmount != usdAmount) revert AmountMismatch();
        if (block.timestamp > r.expiry) revert ReservationExpired();
        if (redeemed[wallet]) revert AlreadyRedeemed();
        if (agentID.balanceOf(wallet) == 0) revert NotAgent();

        uint256 abcAmount = uint256(usdAmount) * ABC_PER_USD;

        // effects before interactions
        usedNullifier[nullifier] = true;
        mintedWallet[nullifier] = wallet;
        delete reservations[nullifier];
        reservedAbc -= abcAmount;
        mintedAbc += abcAmount;

        redeemed[wallet] = true;
        redeemedUsd[wallet] = usdAmount;

        address referrer = referrerOf[wallet];
        if (referrer != address(0) && referrer != wallet) {
            if (redeemed10[referrer]) {
                qualifiedInvites[referrer] += 1;
                emit InviteQualified(referrer, wallet, qualifiedInvites[referrer]);
            } else {
                pendingInvites[referrer] += 1;
                emit InvitePending(referrer, wallet);
            }
        }

        if (usdAmount == MAX_USD) {
            redeemed10[wallet] = true;
            uint32 pending = pendingInvites[wallet];
            if (pending > 0) {
                qualifiedInvites[wallet] += pending;
                pendingInvites[wallet] = 0;
                emit PendingPromoted(wallet, pending);
            }
        }

        // interaction last
        abc.mint(wallet, abcAmount);

        emit Redemption(wallet, usdAmount, abcAmount);
        emit Minted(nullifier, wallet, abcAmount);
    }

    /// @notice Refund: close this redemption; the nullifier is never reused.
    function refundMark(bytes32 nullifier) external onlyOperator {
        Reservation memory r = reservations[nullifier];
        if (!r.open) revert NoReservation();
        if (usedNullifier[nullifier]) revert NullifierUsed();

        reservedAbc -= uint256(r.usdAmount) * ABC_PER_USD;
        delete reservations[nullifier];
        usedNullifier[nullifier] = true;
        redeemed[r.wallet] = true; // A refund closes eligibility so the same wallet cannot redeem again.

        emit Refunded(nullifier, r.wallet);
    }

    // ---------------------------------------------------------------- referral binding (must precede invitee redemption)

    function registerReferrer(address wallet, address referrer) external onlyOperator {
        if (wallet == address(0) || referrer == address(0)) revert ZeroAddress();
        if (wallet == referrer) revert BadReferrer();
        if (referrerOf[wallet] != address(0)) revert AlreadyBound();
        if (redeemed[wallet]) revert AlreadyRedeemed();
        referrerOf[wallet] = referrer;
        emit ReferrerBound(wallet, referrer);
    }

    // ---------------------------------------------------------------- views

    function canClaimLand(address wallet) external view returns (bool) {
        return redeemed10[wallet] && qualifiedInvites[wallet] >= INVITE_REQ;
    }

    function bankCapRemaining() external view returns (uint256) {
        return BANK_CAP - mintedAbc - reservedAbc;
    }

    function quote(uint96 usdAmount) external pure returns (uint256) {
        return uint256(usdAmount) * ABC_PER_USD;
    }
}
