// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract SupplyChainLedger {
    struct AnchorRecord {
        bytes32 merkleRoot;
        uint256 eventCount;
        uint64 timestamp;
        address submitter;
    }

    address public owner;
    mapping(address => bool) public anchorers;
    AnchorRecord[] public anchors;

    event Anchored(
        uint256 indexed index,
        bytes32 merkleRoot,
        uint256 eventCount,
        address submitter
    );
    error NotAuthorized();

    constructor() {
        owner = msg.sender;
        anchorers[msg.sender] = true;
    }

    function setAnchorer(address a, bool ok) external {
        if (msg.sender != owner) revert NotAuthorized();
        anchorers[a] = ok;
    }

    function anchor(bytes32 merkleRoot, uint256 eventCount) external returns (uint256 index) {
        if (!anchorers[msg.sender]) revert NotAuthorized();
        anchors.push(AnchorRecord(merkleRoot, eventCount, uint64(block.timestamp), msg.sender));
        index = anchors.length - 1;
        emit Anchored(index, merkleRoot, eventCount, msg.sender);
    }

    function verifyProof(
        bytes32[] calldata proof,
        bytes32 leaf,
        bytes32 expectedRoot
    ) external pure returns (bool) {
        bytes32 h = leaf;
        for (uint256 i; i < proof.length; ++i) {
            bytes32 s = proof[i];
            h = h <= s
                ? sha256(abi.encodePacked(uint8(1), h, s))
                : sha256(abi.encodePacked(uint8(1), s, h));
        }
        return h == expectedRoot;
    }

    function anchorCount() external view returns (uint256) {
        return anchors.length;
    }

    function getAnchor(uint256 i) external view returns (AnchorRecord memory) {
        return anchors[i];
    }
}
