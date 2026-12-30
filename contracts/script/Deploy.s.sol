// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {AetherisVault} from "../src/AetherisVault.sol";
import {AaveV3Adapter, IAavePool, IAToken} from "../src/adapters/AaveV3Adapter.sol";

/// @notice Deploys the USDT0 vault and its Tydro lending strategy, and proposes the strategy (it can receive
/// money once `strategyDelay` has passed and the admin calls addStrategy). Run by the wallet named as admin:
///   forge script script/Deploy.s.sol --rpc-url https://rpc-gel.inkonchain.com --account <name> --broadcast
contract Deploy is Script {
    string cfg;

    function a(string memory k) internal view returns (address) {
        return vm.parseJsonAddress(cfg, k);
    }

    function u(string memory k) internal view returns (uint256) {
        return vm.parseJsonUint(cfg, k);
    }

    function run() external returns (AetherisVault vault, AaveV3Adapter lend) {
        cfg = vm.readFile(vm.envOr("CONFIG", string("config/mainnet.json")));
        address admin = a(".roles.admin");
        address agent = a(".roles.agent");
        address guardian = a(".roles.guardian");
        require(admin != address(0) && guardian != address(0), "set admin and guardian in the config");
        // The agent may be left as zero and granted later: vault.grantRole(vault.AGENT_ROLE(), agent).
        require(agent != admin, "the agent needs its own wallet");

        vm.startBroadcast();
        (, address me,) = vm.readCallers();
        require(me == admin, "run this from the admin wallet");
        vault = new AetherisVault(
            IERC20(a(".asset")),
            vm.parseJsonString(cfg, ".vault.name"),
            vm.parseJsonString(cfg, ".vault.symbol"),
            admin,
            agent,
            guardian,
            u(".strategyDelay"),
            AetherisVault.Limits({
                depositCap: u(".limits.depositCap"),
                maxMoveBps: uint16(u(".limits.maxMoveBps")),
                minIdleBps: uint16(u(".limits.minIdleBps")),
                minInterval: uint32(u(".limits.minInterval"))
            })
        );
        lend = new AaveV3Adapter(address(vault), IAavePool(a(".tydro.pool")), IAToken(a(".tydro.aUSDT0")), "Tydro USDT0 lending");
        vault.proposeStrategy(lend, uint16(u(".tydro.maxBps")));
        if (u(".fee.performanceBps") > 0) vault.setFee(uint16(u(".fee.performanceBps")), a(".fee.recipient"));
        vm.stopBroadcast();

        string memory k = "d";
        vm.serializeAddress(k, "AetherisVault", address(vault));
        vm.serializeAddress(k, "TydroAdapter", address(lend));
        string memory json = vm.serializeUint(k, "deployBlock", block.number);
        vm.createDir("deployments", true);
        string memory path = string.concat("deployments/", vm.envOr("DEPLOY_NAME", vm.toString(block.chainid)), ".json");
        vm.writeJson(json, path);
        console2.log("AetherisVault", address(vault));
        console2.log("TydroAdapter ", address(lend));
        if (agent == address(0)) console2.log("No agent yet: the admin grants AGENT_ROLE once the agent wallet exists.");
        console2.log("Strategy proposed; addStrategy(0) opens it after", u(".strategyDelay"), "seconds. Wrote", path);
    }
}
