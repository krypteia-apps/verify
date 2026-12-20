#!/usr/bin/env -S npx tsx
// Usage: tsx src/cli.ts [address]
// Without an address, checks every Krypteia contract. Set RPC_URL to use another Robinhood Chain RPC.
// Exit code: 0 everything checked is the published source, 1 something is not, 2 bad input or the chain could not be read.
import { check, checkAll, type Result } from "./check.ts";
import { NETWORK } from "./networks.ts";

const args = process.argv.slice(2);
if (args.length > 1) {
  console.error("Usage: tsx src/cli.ts [address]");
  process.exit(2);
}

function line(r: Result): { ok: boolean; text: string } {
  switch (r.status) {
    case "invalid-address":
      return { ok: false, text: `"${r.input}" is not an address. Expected 0x followed by 40 hex characters.` };
    case "krypteia-contract":
      return { ok: true, text: `match     ${r.build.name.padEnd(16)} ${r.address}  ${NETWORK.explorer}/address/${r.address}` };
    case "wrong-slots":
      return { ok: false, text: `MISMATCH  ${r.build.name.padEnd(16)} ${r.address}: the code is right but ${r.problems.join("; ")}` };
    case "changed-code":
      return { ok: false, text: `MISMATCH  ${r.build.name.padEnd(16)} ${r.address}: the code is not the published ${r.build.name} (it changed or there is no contract there)` };
    case "same-code-other-address":
      return { ok: false, text: `NOT THE DEPLOYMENT  ${r.address} has the code of ${r.build.name}, but the Krypteia ${r.build.name} is at ${r.build.address}` };
    case "no-code":
      return { ok: false, text: `Not a Krypteia contract. There is no contract at ${r.address} on ${NETWORK.name} (${NETWORK.id}).` };
    case "other-contract":
      return { ok: false, text: `Not a Krypteia contract. ${r.address} is a contract on ${NETWORK.name} (${NETWORK.id}), but its code is none of the published contracts.` };
  }
}

try {
  const results = args[0] ? [await check(args[0])] : await checkAll();
  if (results.some((r) => r.status === "invalid-address")) {
    console.error(line(results[0]).text);
    process.exit(2);
  }
  console.log(`chain     ${NETWORK.id}  (${NETWORK.rpc})`);
  const lines = results.map(line);
  for (const l of lines) console.log(l.text);
  const failed = lines.filter((l) => !l.ok).length;
  console.log(failed ? `\n${failed} of ${lines.length} did not pass.` : `\nEvery contract checked is the published source.`);
  process.exit(failed ? 1 : 0);
} catch (e) {
  console.error(`Could not read ${NETWORK.name}: ${(e as Error).message.split("\n")[0]}`);
  process.exit(2);
}
