// Checks on-chain runtime code against the pinned builds of the Krypteia contracts (src/builds.json).
// Three things differ between a build and a deployment and are zeroed before hashing: the immutable slots, the library link
// slots and the metadata trailer. The slots are not ignored: their values are read and compared with the expected ones.
import { createHash } from "node:crypto";
import { hexToBytes, type Hex } from "viem";
import buildsJson from "./builds.json" with { type: "json" };

export type Slot = { start: number; length: number; value: string };
export type Build = {
  name: string;
  address: string;
  runtimeLength: number;
  masks: number[][];
  maskedSha256: string;
  immutables: Slot[];
  links: Slot[];
};

export const BUILDS = buildsJson as Build[];

const slotValue = (bytes: Uint8Array, s: Slot) => "0x" + Buffer.from(bytes.slice(s.start + s.length - 20, s.start + s.length)).toString("hex");

/** True when `code` has the length and the masked SHA-256 of the build. The slot values are not looked at. */
export function sameCode(code: Hex | undefined, build: Build): boolean {
  if (!code || code === "0x") return false;
  const raw = hexToBytes(code);
  if (raw.length !== build.runtimeLength) return false;
  const bytes = raw.slice();
  for (const [start, length] of build.masks) bytes.fill(0, start, start + length);
  return createHash("sha256").update(bytes).digest("hex") === build.maskedSha256;
}

/** The slots of `code` whose value is not the expected one. Empty when everything is as pinned. */
export function wrongSlots(code: Hex, build: Build): string[] {
  const raw = hexToBytes(code);
  return [...build.immutables, ...build.links]
    .map((s) => ({ s, found: slotValue(raw, s) }))
    .filter(({ s, found }) => found.toLowerCase() !== s.value.toLowerCase())
    .map(({ s, found }) => `slot at byte ${s.start} holds ${found}, expected ${s.value}`);
}

/** The build whose code `code` is, whatever the address. */
export function identify(code: Hex | undefined): Build | undefined {
  return BUILDS.find((b) => sameCode(code, b));
}
