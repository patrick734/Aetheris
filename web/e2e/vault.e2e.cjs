// Browser check of the vault page against an Ink fork with the vault deployed and seeded (see README):
// a test wallet deposits and withdraws through the page, checked on-chain. Screenshots go to the given dir.
//   FORK_RPC=http://127.0.0.1:8556 SITE=http://localhost:3340 VAULT=0x... node e2e/vault.e2e.cjs [dir]
const { chromium } = require("playwright");
const { execSync } = require("child_process");
const A = process.env.FORK_RPC || "http://127.0.0.1:8556", SITE = process.env.SITE || "http://localhost:3340", V = process.env.VAULT, OUT = process.argv[2] || ".";
const U0 = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"; // anvil's public dev account
const cast = (a) => execSync(`cast ${a} -r ${A}`, { encoding: "utf8" }).trim().split(" ")[0];
const inject = () => {
  window.ethereum = {
    request: async ({ method, params }) => {
      if (method === "eth_requestAccounts" || method === "eth_accounts") return ["0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"];
      if (method === "eth_chainId") return "0xdef1";
      const r = await fetch(window.__FORK_RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params ?? [] }) });
      const j = await r.json(); if (j.error) throw Object.assign(new Error(j.error.message), j.error); return j.result;
    },
    on() {}, removeListener() {},
  };
};
(async () => {
  if (!V) throw new Error("set VAULT");
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript((rpc) => { window.__FORK_RPC = rpc; }, A);
  await p.addInitScript(inject);
  await p.clock.install({ time: new Date(Number(cast("block -f timestamp")) * 1000) }); await p.clock.resume();
  await p.goto(SITE, { waitUntil: "networkidle" }); await p.waitForTimeout(4000);
  await p.screenshot({ path: OUT + "/aeth-home.png", fullPage: true });
  await p.goto(SITE + "/app", { waitUntil: "networkidle" }); await p.waitForTimeout(2000);
  await p.getByRole("button", { name: /Connect wallet/ }).first().click(); await p.waitForTimeout(4000);
  await p.screenshot({ path: OUT + "/aeth-app.png", fullPage: true });

  const before = BigInt(cast(`call ${V} "balanceOf(address)(uint256)" ${U0}`));
  await p.getByLabel("Amount in USDT0").fill("1000");
  await p.getByRole("button", { name: "Deposit", exact: true }).click(); await p.waitForTimeout(12000);
  const mid = BigInt(cast(`call ${V} "balanceOf(address)(uint256)" ${U0}`));
  console.log("deposit ok:", mid > before, "note:", (await p.locator("text=Done.").count()) > 0);
  await p.getByRole("button", { name: "withdraw" }).click();
  await p.getByLabel("Amount in USDT0").fill("500");
  await p.getByRole("button", { name: "Withdraw", exact: true }).click(); await p.waitForTimeout(10000);
  const after = BigInt(cast(`call ${V} "balanceOf(address)(uint256)" ${U0}`));
  console.log("withdraw ok:", after < mid);
  await p.screenshot({ path: OUT + "/aeth-app-after.png", fullPage: true });
  await p.goto(SITE + "/points", { waitUntil: "networkidle" }); await p.waitForTimeout(3000);
  await p.screenshot({ path: OUT + "/aeth-points.png", fullPage: true });
  console.log("page errors:", errs);
  console.log(mid > before && after < mid && errs.length === 0 ? "E2E PASSED" : "E2E FAILED");
  await b.close();
})().catch((e) => { console.error("E2E FAILED", e.message); process.exit(1); });
