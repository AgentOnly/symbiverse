// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import {Land} from "../Land.sol";

/// @notice Security test helper: reenters claim when receiving an NFT.
contract ReentrantClaimer is IERC721Receiver {
    Land public immutable land;

    constructor(Land land_) {
        land = land_;
    }

    function attack() external {
        land.claim();
    }

    function onERC721Received(address, address, uint256, bytes calldata) external returns (bytes4) {
        land.claim();
        return IERC721Receiver.onERC721Received.selector;
    }
}
