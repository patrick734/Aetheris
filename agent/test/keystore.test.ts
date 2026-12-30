import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";
import { decryptKeystore } from "../src/keystore.js";

const cast = (() => {
  try {
    execFileSync("cast", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!cast)("decryptKeystore (against a keystore written by cast)", () => {
  // anvil's first test key: public, never holds real funds
  const key = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
  const dir = mkdtempSync(join(tmpdir(), "ks-"));
  execFileSync("cast", ["wallet", "import", "t", "--private-key", key, "--unsafe-password", "pw-123", "--keystore-dir", dir], { stdio: "ignore" });
  const json = readFileSync(join(dir, readdirSync(dir)[0]!), "utf8");

  it("recovers the key with the right password", () => {
    const pk = decryptKeystore(json, "pw-123");
    expect(pk).toBe(key);
    expect(privateKeyToAccount(pk).address).toBe("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266");
  });

  it("rejects a wrong password", () => {
    expect(() => decryptKeystore(json, "nope")).toThrow(/Wrong keystore password/);
  });
});
