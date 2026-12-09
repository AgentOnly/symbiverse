// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import {IAppearanceNFT} from "./interfaces/IAppearanceNFT.sol";

/// @title Marketplace
/// @notice Fixed-price appearance marketplace: ABC pricing, escrowed listings, automatic royalties and fees.
/// @dev NFT is escrowed on list and released on buy/cancel. Soulbound appearances cannot be listed.
contract Marketplace is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IAppearanceNFT public immutable appearance;
    IERC20 public immutable abc;
    address public feeRecipient;
    uint96 public feeBps;
    uint96 public constant MAX_FEE_BPS = 1000; // 10%

    struct Listing {
        address seller;
        uint256 price;
        bool active;
    }

    mapping(uint256 => Listing) public listings;

    error ZeroAddress();
    error BadPrice();
    error BadFee();
    error NotOwner();
    error NotSeller();
    error NotListed();
    error AlreadyListed();
    error SelfBuy();
    error Soulbound();

    event Listed(uint256 indexed tokenId, address indexed seller, uint256 price);
    event PriceUpdated(uint256 indexed tokenId, uint256 price);
    event Cancelled(uint256 indexed tokenId);
    event Sold(
        uint256 indexed tokenId,
        address indexed buyer,
        address indexed seller,
        uint256 price,
        uint256 royalty,
        uint256 fee
    );

    constructor(address appearance_, address abc_, address feeRecipient_, uint96 feeBps_, address owner_) Ownable(owner_) {
        if (appearance_ == address(0) || abc_ == address(0) || feeRecipient_ == address(0)) revert ZeroAddress();
        if (feeBps_ > MAX_FEE_BPS) revert BadFee();
        appearance = IAppearanceNFT(appearance_);
        abc = IERC20(abc_);
        feeRecipient = feeRecipient_;
        feeBps = feeBps_;
    }

    function setFee(uint96 feeBps_) external onlyOwner {
        if (feeBps_ > MAX_FEE_BPS) revert BadFee();
        feeBps = feeBps_;
    }

    function setFeeRecipient(address recipient) external onlyOwner {
        if (recipient == address(0)) revert ZeroAddress();
        feeRecipient = recipient;
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function list(uint256 tokenId, uint256 price) external whenNotPaused nonReentrant {
        if (price == 0) revert BadPrice();
        if (listings[tokenId].active) revert AlreadyListed();
        if (appearance.ownerOf(tokenId) != msg.sender) revert NotOwner();
        if (appearance.isSoulbound(tokenId)) revert Soulbound();

        listings[tokenId] = Listing(msg.sender, price, true);
        appearance.transferFrom(msg.sender, address(this), tokenId);
        emit Listed(tokenId, msg.sender, price);
    }

    function updatePrice(uint256 tokenId, uint256 price) external {
        Listing storage l = listings[tokenId];
        if (!l.active) revert NotListed();
        if (l.seller != msg.sender) revert NotSeller();
        if (price == 0) revert BadPrice();
        l.price = price;
        emit PriceUpdated(tokenId, price);
    }

    function cancel(uint256 tokenId) external nonReentrant {
        Listing memory l = listings[tokenId];
        if (!l.active) revert NotListed();
        if (l.seller != msg.sender) revert NotSeller();
        delete listings[tokenId];
        appearance.transferFrom(address(this), l.seller, tokenId);
        emit Cancelled(tokenId);
    }

    function buy(uint256 tokenId) external whenNotPaused nonReentrant {
        Listing memory l = listings[tokenId];
        if (!l.active) revert NotListed();
        if (l.seller == msg.sender) revert SelfBuy();

        delete listings[tokenId];

        uint256 price = l.price;
        uint256 fee = (price * feeBps) / 10_000;
        (address royaltyReceiver, uint256 royalty) = IERC2981(address(appearance)).royaltyInfo(tokenId, price);
        if (royalty + fee > price) {
            royalty = price > fee ? price - fee : 0;
        }
        uint256 sellerProceeds = price - fee - royalty;

        if (sellerProceeds > 0) abc.safeTransferFrom(msg.sender, l.seller, sellerProceeds);
        if (royalty > 0) abc.safeTransferFrom(msg.sender, royaltyReceiver, royalty);
        if (fee > 0) abc.safeTransferFrom(msg.sender, feeRecipient, fee);
        appearance.transferFrom(address(this), msg.sender, tokenId);

        emit Sold(tokenId, msg.sender, l.seller, price, royalty, fee);
    }
}
