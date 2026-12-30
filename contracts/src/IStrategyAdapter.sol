// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @notice One place the vault can put its asset to work (a lending market, later a perps hedge).
/// Only its vault can move money in or out, and money only ever comes back to the vault.
interface IStrategyAdapter {
    function name() external view returns (string memory);
    function vault() external view returns (address);
    function asset() external view returns (address);
    /// Everything the adapter holds, valued in the vault's asset.
    function totalAssets() external view returns (uint256);
    /// How much of it could be sent back to the vault right now.
    function available() external view returns (uint256);
    /// How much more it can take right now (type(uint256).max if unlimited), e.g. a lending market's supply cap.
    function capacity() external view returns (uint256);
    /// The vault has just transferred `assets` here; put them to work.
    function deposit(uint256 assets) external;
    /// Send up to `assets` back to the vault; returns what was sent.
    function withdraw(uint256 assets) external returns (uint256 sent);
}
