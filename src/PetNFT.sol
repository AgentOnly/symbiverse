// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {IAgentID} from "./interfaces/IAgentID.sol";

/// @title PetNFT
/// @notice One ERC-1155 pet series (PopCat). Distribution is operator-driven;
///         campaign quotas live off-chain. One copy per wallet.
contract PetNFT is ERC1155, Ownable, Pausable, ReentrancyGuard {
    using Strings for uint256;

    uint256 public constant POPCAT = 1;
    IAgentID public immutable agentID;

    address public minter;
    uint256 public totalMinted;
    string public baseURI;
    mapping(address => bool) public minted;

    event MinterChanged(address indexed minter);
    event Minted(address indexed wallet, uint256 indexed tokenId, uint256 amount);
    event BaseURIChanged(string baseURI);

    error NotMinter();
    error NotAgent();
    error AlreadyMinted();
    error ZeroAddress();
    error BadTokenId();

    constructor(address agentID_, address minter_, address owner_)
        ERC1155("")
        Ownable(owner_)
    {
        if (agentID_ == address(0) || minter_ == address(0)) revert ZeroAddress();
        agentID = IAgentID(agentID_);
        minter = minter_;
    }

    modifier onlyMinter() {
        if (msg.sender != minter) revert NotMinter();
        _;
    }

    function setMinter(address minter_) external onlyOwner {
        if (minter_ == address(0)) revert ZeroAddress();
        minter = minter_;
        emit MinterChanged(minter_);
    }

    function setBaseURI(string calldata baseURI_) external onlyOwner {
        baseURI = baseURI_;
        emit BaseURIChanged(baseURI_);
    }

    /// @notice Operator/manual mint. The caller checks campaign eligibility off-chain.
    function mint(address to) external onlyMinter nonReentrant whenNotPaused returns (uint256) {
        if (to == address(0)) revert ZeroAddress();
        if (agentID.balanceOf(to) == 0) revert NotAgent();
        if (minted[to]) revert AlreadyMinted();

        minted[to] = true;
        totalMinted += 1;
        _mint(to, POPCAT, 1, "");
        emit Minted(to, POPCAT, 1);
        return POPCAT;
    }

    function uri(uint256 tokenId) public view override returns (string memory) {
        if (tokenId != POPCAT) revert BadTokenId();
        return string.concat(baseURI, tokenId.toString(), ".json");
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }
}
