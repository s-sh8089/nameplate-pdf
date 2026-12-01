// Usage: npm run hash -- "<passphrase>"
// Prints the SHA-256 hex to use as NEXT_PUBLIC_PASSPHRASE_HASH (same normalization as the app: NFKC + trim).
import { createHash } from "node:crypto";

const pass = process.argv[2];
if (!pass) {
  console.error('usage: npm run hash -- "<passphrase>"');
  process.exit(1);
}
console.log(createHash("sha256").update(pass.normalize("NFKC").trim()).digest("hex"));
