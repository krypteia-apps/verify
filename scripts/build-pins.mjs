// Regenerates src/builds.json from a build of krypteia-apps/contracts.
//   (cd ../contracts && forge build) && node scripts/build-pins.mjs ../contracts
// Each entry pins the runtime code of one deployed contract: its length, the byte ranges that differ between a build and a
// deployment (immutable slots, library link slots, the metadata trailer), the SHA-256 of the code with those ranges zeroed, and
// the values the immutable and link slots must hold.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { getAddress } from "viem";

const dir = resolve(process.argv[2] ?? "../contracts");
const deployments = JSON.parse(readFileSync(resolve(dir, "deployments/4663.json"), "utf8"));
const POSEIDON = {
  PoseidonT2: "0x369b1730a8fa00b0b09a1fd84721fce530ca8ece",
  PoseidonT3: "0x6ea4e0cad1d37b4dc04f0c4dd57087a82dd664ce",
  PoseidonT4: "0x5ccc54b25034ca0105e0dbce33564121cff55455",
};
const VERIFIER = "0x0d08fe76e404c8b2f505d75b0cfab2eb1964067f";
const POOL_MANAGER = "0x8366a39cc670b4001a1121b8f6a443a643e40951";
const ERC6538 = "0x6538e6bf4b0ebd30a8ea093027ac2422ce5d6538";
const ERC5564 = "0x55649e01b5df198d18d95b5cc5051630cfd45564";

const targets = [
  { name: "ShieldedPool", address: deployments.ShieldedPool, artifact: "out/ShieldedPool.sol/ShieldedPool.json", immutables: [VERIFIER, VERIFIER] },
  { name: "UniswapAdapter", address: deployments.SwapAdapter, artifact: "out/UniswapAdapter.sol/UniswapAdapter.poseidon.json", immutables: [POOL_MANAGER] },
  { name: "StealthRegistry", address: deployments.StealthRegistry, artifact: "out/StealthRegistry.sol/StealthRegistry.poseidon.json", immutables: [ERC6538, ERC5564] },
  { name: "Groth16Verifier", address: VERIFIER, artifact: "out/Groth16Verifier.sol/Groth16Verifier.poseidon.json", immutables: [] },
];

const builds = targets.map((t) => {
  const art = JSON.parse(readFileSync(resolve(dir, t.artifact), "utf8")).deployedBytecode;
  const bytes = Buffer.from(art.object.slice(2).replace(/__\$[0-9a-fA-F]{34}\$__/g, "0".repeat(40)), "hex");
  const immutables = Object.values(art.immutableReferences ?? {}).flatMap((list, slot) => list.map((r) => ({ start: r.start, length: r.length, value: t.immutables[slot] })));
  const links = Object.values(art.linkReferences ?? {}).flatMap((f) => Object.entries(f).flatMap(([lib, list]) => list.map((r) => ({ start: r.start, length: r.length, value: POSEIDON[lib] }))));
  const cbor = (bytes[bytes.length - 2] << 8) | bytes[bytes.length - 1];
  const masks = [...immutables, ...links].map((r) => [r.start, r.length]);
  masks.push([bytes.length - cbor - 2, cbor + 2]);
  const masked = Buffer.from(bytes);
  for (const [s, l] of masks) masked.fill(0, s, s + l);
  return {
    name: t.name,
    address: getAddress(t.address),
    runtimeLength: bytes.length,
    masks,
    maskedSha256: createHash("sha256").update(masked).digest("hex"),
    immutables,
    links,
  };
});
writeFileSync(new URL("../src/builds.json", import.meta.url), JSON.stringify(builds, null, 2) + "\n");
console.log(builds.map((b) => `${b.name} ${b.runtimeLength} ${b.maskedSha256}`).join("\n"));
