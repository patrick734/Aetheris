import { createDecipheriv, scryptSync, pbkdf2Sync } from "node:crypto";
import { readFileSync } from "node:fs";
import { bytesToHex, hexToBytes, keccak256, concatBytes, type Hex } from "viem";

interface V3 {
  crypto: {
    cipher: string;
    ciphertext: string;
    cipherparams: { iv: string };
    kdf: "scrypt" | "pbkdf2";
    kdfparams: { dklen: number; salt: string; n?: number; r?: number; p?: number; c?: number; prf?: string };
    mac: string;
  };
}

const h = (s: string) => hexToBytes(`0x${s.replace(/^0x/, "")}`);

/** Decrypts a Web3 Secret Storage v3 keystore (the format `cast wallet import` writes). */
export function decryptKeystore(json: string, password: string): Hex {
  const { crypto: c } = JSON.parse(json) as V3;
  const salt = Buffer.from(h(c.kdfparams.salt));
  const dklen = c.kdfparams.dklen;
  let key: Buffer;
  if (c.kdf === "scrypt") {
    const { n = 0, r = 8, p = 1 } = c.kdfparams;
    key = scryptSync(password, salt, dklen, { N: n, r, p, maxmem: 256 * n * r + 64 * 1024 * 1024 });
  } else if (c.kdf === "pbkdf2") {
    if (c.kdfparams.prf !== "hmac-sha256") throw new Error(`Unsupported pbkdf2 prf ${c.kdfparams.prf}`);
    key = pbkdf2Sync(password, salt, c.kdfparams.c ?? 0, dklen, "sha256");
  } else throw new Error(`Unsupported kdf ${String(c.kdf)}`);

  const ciphertext = h(c.ciphertext);
  const mac = keccak256(concatBytes([key.subarray(16, 32), ciphertext]));
  if (mac.slice(2).toLowerCase() !== c.mac.replace(/^0x/, "").toLowerCase()) throw new Error("Wrong keystore password");
  if (c.cipher !== "aes-128-ctr") throw new Error(`Unsupported cipher ${c.cipher}`);
  const d = createDecipheriv("aes-128-ctr", key.subarray(0, 16), Buffer.from(h(c.cipherparams.iv)));
  return bytesToHex(Buffer.concat([d.update(ciphertext), d.final()]));
}

export function loadKeystore(path: string, password: { value?: string; file?: string }): Hex {
  const pw = password.file ? readFileSync(password.file, "utf8").replace(/\r?\n$/, "") : password.value;
  if (pw === undefined) throw new Error("Set KEYSTORE_PASSWORD_FILE (or KEYSTORE_PASSWORD) to unlock the agent keystore");
  return decryptKeystore(readFileSync(path, "utf8"), pw);
}
