// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

/// @notice Test stand-in: holding any token counts as an Agent ID.
contract MockAgentID is ERC721 {
    uint256 private _next = 1;
    mapping(address => uint256) public lastToken;

    constructor() ERC721("Mock Agent ID", "MAID") {}

    function mint(address to) external returns (uint256 id) {
        id = _next++;
        lastToken[to] = id;
        _mint(to, id);
    }
}
