// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

interface IRegisteredUsers {
    function isUser(address account) external view returns (bool);
}

/// @title PetNFT
/// @notice One ERC-1155 pet series (PopCat). Public claim can be switched on/off.
contract PetNFT is ERC1155, Ownable, Pausable, ReentrancyGuard {
    using Strings for uint256;

    uint256 public constant POPCAT = 1;

    IRegisteredUsers public immutable userRegistry;
    address public operator;
    bool public claimEnabled;
    uint256 public totalMinted;
    string public baseURI;
    mapping(address => bool) public claimed;

    event Claimed(address indexed wallet, uint256 indexed tokenId, uint256 amount);
    event OperatorChanged(address indexed operator);
    event ClaimEnabledChanged(bool enabled);
    event BaseURIChanged(string baseURI);

    error NotOperator();
    error AlreadyClaimed();
    error ClaimClosed();
    error ZeroAddress();
    error BadTokenId();
    error NotRegistered();

    constructor(address userRegistry_, address operator_, address owner_) ERC1155("") Ownable(owner_) {
        if (userRegistry_ == address(0) || operator_ == address(0)) revert ZeroAddress();
        userRegistry = IRegisteredUsers(userRegistry_);
        operator = operator_;
        claimEnabled = true;
    }

    modifier onlyOperator() {
        if (msg.sender != operator) revert NotOperator();
        _;
    }

    function setOperator(address operator_) external onlyOwner {
        if (operator_ == address(0)) revert ZeroAddress();
        operator = operator_;
        emit OperatorChanged(operator_);
    }

    /// @notice Owner switch: false closes public claims, but operator mints still work.
    function setClaimEnabled(bool enabled) external onlyOwner {
        claimEnabled = enabled;
        emit ClaimEnabledChanged(enabled);
    }

    function setBaseURI(string calldata baseURI_) external onlyOwner {
        baseURI = baseURI_;
        emit BaseURIChanged(baseURI_);
    }

    /// @notice Public claim: one copy per wallet, no allowlist.
    function claim() external nonReentrant whenNotPaused returns (uint256) {
        if (!claimEnabled) revert ClaimClosed();
        return _claim(msg.sender);
    }

    /// @notice Operator mint for manual distributions / airdrops.
    function mint(address to) external onlyOperator nonReentrant whenNotPaused returns (uint256) {
        return _claim(to);
    }

    function _claim(address to) internal returns (uint256) {
        if (to == address(0)) revert ZeroAddress();
        if (!userRegistry.isUser(to)) revert NotRegistered();
        if (claimed[to]) revert AlreadyClaimed();
        claimed[to] = true;
        totalMinted += 1;
        _mint(to, POPCAT, 1, "");
        emit Claimed(to, POPCAT, 1);
        return POPCAT;
    }

    function uri(uint256 tokenId) public view override returns (string memory) {
        if (tokenId != POPCAT) revert BadTokenId();
        return string.concat(baseURI, tokenId.toString(), ".json");
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }
}
