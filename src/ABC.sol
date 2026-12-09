// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title ABC
/// @notice Fixed-supply utility token (21,000,000); only Bank can mint.
contract ABC is ERC20, Ownable {
    uint256 public constant MAX_SUPPLY = 21_000_000 ether;

    address public bank;

    error NotBank();
    error SupplyCapExceeded();
    error ZeroAddress();

    event BankChanged(address indexed bank);

    constructor(address owner_) ERC20("ABC", "ABC") Ownable(owner_) {}

    function setBank(address bank_) external onlyOwner {
        if (bank_ == address(0)) revert ZeroAddress();
        bank = bank_;
        emit BankChanged(bank_);
    }

    /// @notice Bank-only mint; hard supply cap.
    function mint(address to, uint256 amount) external {
        if (msg.sender != bank) revert NotBank();
        if (totalSupply() + amount > MAX_SUPPLY) revert SupplyCapExceeded();
        _mint(to, amount);
    }
}
