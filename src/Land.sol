// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

import {Bank} from "./Bank.sol";

/// @title Land
/// @notice 10,000 Land NFTs (ERC-721), non-transferable in v1; eligibility is checked by Bank.
contract Land is ERC721, Ownable2Step, ReentrancyGuard, Pausable {
    Bank public immutable bank;
    uint256 public immutable MAX_SUPPLY;

    uint256 public totalMinted;
    mapping(address => bool) public claimed;

    string public baseURI;

    error ZeroAddress();
    error NotEligible();
    error AlreadyClaimed();
    error SoldOut();
    error NonTransferable();

    event LandClaimed(address indexed owner, uint256 indexed tokenId);

    constructor(address bank_, uint256 maxSupply_, address owner_) ERC721("SymbiVerse Land", "SVLAND") Ownable(owner_) {
        if (bank_ == address(0)) revert ZeroAddress();
        bank = Bank(bank_);
        MAX_SUPPLY = maxSupply_;
    }

    /// @notice Claim after eligibility is met; one plot per address, tokenId starts at 1.
    function claim() external nonReentrant whenNotPaused returns (uint256 tokenId) {
        if (!bank.canClaimLand(msg.sender)) revert NotEligible();
        if (claimed[msg.sender]) revert AlreadyClaimed();
        if (totalMinted >= MAX_SUPPLY) revert SoldOut();

        claimed[msg.sender] = true;
        tokenId = ++totalMinted;
        _safeMint(msg.sender, tokenId);
        emit LandClaimed(msg.sender, tokenId);
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function setBaseURI(string calldata baseURI_) external onlyOwner {
        baseURI = baseURI_;
    }

    function _baseURI() internal view override returns (string memory) {
        return baseURI;
    }

    /// @dev v1 is non-transferable: only mint (from=0) and burn (to=0) are allowed.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) revert NonTransferable();
        return super._update(to, tokenId, auth);
    }
}
