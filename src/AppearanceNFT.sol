// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

import {IAppearanceNFT} from "./interfaces/IAppearanceNFT.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";

/// @title AppearanceNFT
/// @notice Pet appearance (skin): tradeable ERC-721; commemorative skins can be soulbound.
/// @dev Stats are off-chain; the token only describes the 3D model and materials.
contract AppearanceNFT is ERC721Enumerable, ERC2981, Ownable2Step, Pausable, IAppearanceNFT {
    struct Appearance {
        bytes32 species;      // keccak256("shiba") etc.; new pets can reuse this field
        string uri;           // metadata (model / animations / thumbnail)
        bytes32 metadataHash; // content hash
        address creator;      // creator, used for royalties and display
        bool soulbound;       // commemorative skin: non-transferable
    }

    mapping(uint256 => Appearance) public appearances;
    uint256 public nextTokenId = 1;
    address public minter;

    error NotMinter();
    error ZeroAddress();
    error Soulbound();

    event MinterChanged(address indexed minter);
    event AppearanceMinted(
        uint256 indexed tokenId,
        address indexed to,
        address indexed creator,
        bytes32 species,
        bool soulbound,
        string uri
    );

    modifier onlyMinter() {
        if (msg.sender != minter) revert NotMinter();
        _;
    }

    constructor(address owner_, address royaltyReceiver_, uint96 royaltyBps_)
        ERC721("SymbiVerse Appearance", "SVAP")
        Ownable(owner_)
    {
        if (royaltyReceiver_ == address(0)) revert ZeroAddress();
        _setDefaultRoyalty(royaltyReceiver_, royaltyBps_);
    }

    function setMinter(address minter_) external onlyOwner {
        if (minter_ == address(0)) revert ZeroAddress();
        minter = minter_;
        emit MinterChanged(minter_);
    }

    function setDefaultRoyalty(address receiver, uint96 bps) external onlyOwner {
        if (receiver == address(0)) revert ZeroAddress();
        _setDefaultRoyalty(receiver, bps);
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    /// @notice Platform/creator mint; species and metadata come from the off-chain asset pipeline.
    function mint(
        address to,
        address creator,
        bytes32 species,
        string calldata uri,
        bytes32 metadataHash,
        bool soulbound
    ) external onlyMinter whenNotPaused returns (uint256 tokenId) {
        if (to == address(0) || creator == address(0)) revert ZeroAddress();
        tokenId = nextTokenId++;
        appearances[tokenId] = Appearance(species, uri, metadataHash, creator, soulbound);
        _safeMint(to, tokenId);
        emit AppearanceMinted(tokenId, to, creator, species, soulbound, uri);
    }

    function isSoulbound(uint256 tokenId) external view returns (bool) {
        _requireOwned(tokenId);
        return appearances[tokenId].soulbound;
    }

    /// @notice Convenience query: all appearances owned by an address (for frontends/indexers).
    function tokensOfOwner(address owner) external view returns (uint256[] memory ids) {
        uint256 n = balanceOf(owner);
        ids = new uint256[](n);
        for (uint256 i = 0; i < n; i++) {
            ids[i] = tokenOfOwnerByIndex(owner, i);
        }
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return appearances[tokenId].uri;
    }

    /// @dev Soulbound tokens can only be minted/burned, never transferred.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0) && appearances[tokenId].soulbound) {
            revert Soulbound();
        }
        return super._update(to, tokenId, auth);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721Enumerable, ERC2981, IERC165)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
