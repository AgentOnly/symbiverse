// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

interface IUserRegistry {
    function isUser(address account) external view returns (bool);
}

/// @title UserRegistry
/// @notice Records wallets that completed SymbiVerse login. Pet claims require membership.
contract UserRegistry is Ownable, IUserRegistry {
    address public operator;
    mapping(address => bool) public users;

    event OperatorChanged(address indexed operator);
    event UserRecorded(address indexed user);

    error NotOperator();
    error ZeroAddress();

    constructor(address operator_, address owner_) Ownable(owner_) {
        if (operator_ == address(0)) revert ZeroAddress();
        operator = operator_;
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

    function record(address user) external onlyOperator {
        if (user == address(0)) revert ZeroAddress();
        if (!users[user]) {
            users[user] = true;
            emit UserRecorded(user);
        }
    }

    function recordMany(address[] calldata list) external onlyOperator {
        for (uint256 i = 0; i < list.length; i++) {
            address user = list[i];
            if (user == address(0)) revert ZeroAddress();
            if (!users[user]) {
                users[user] = true;
                emit UserRecorded(user);
            }
        }
    }

    function isUser(address account) external view returns (bool) {
        return users[account];
    }
}
