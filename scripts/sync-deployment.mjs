// Copies contracts/deployments/<chain>.json into the site (web/src/lib/deployment.json).
import fs from "node:fs";
const name = process.argv[2] || "57073";
const src = new URL(`../contracts/deployments/${name}.json`, import.meta.url);
const dst = new URL("../web/src/lib/deployment.json", import.meta.url);
const d = JSON.parse(fs.readFileSync(src, "utf8"));
fs.writeFileSync(dst, JSON.stringify(d, null, 2) + "\n");
for (const [k, v] of Object.entries(d)) console.log(`  ${k.padEnd(16)} ${v}`);
