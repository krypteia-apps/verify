import { createPublicClient, getAddress, http, isAddress, type Address } from "viem";
import { NETWORK } from "./networks.ts";
import { BUILDS, identify, sameCode, wrongSlots, type Build } from "./verify.ts";

export type Result =
  | { status: "krypteia-contract"; address: Address; build: Build }
  | { status: "wrong-slots"; address: Address; build: Build; problems: string[] }
  | { status: "changed-code"; address: Address; build: Build }
  | { status: "same-code-other-address"; address: Address; build: Build }
  | { status: "no-code"; address: Address }
  | { status: "other-contract"; address: Address }
  | { status: "invalid-address"; input: string };

/** Reads the code of an address; `undefined` when there is none. Throws when the RPC cannot be reached. */
export type CodeReader = (address: Address) => Promise<`0x${string}` | undefined>;

export const readCodeFromRpc: CodeReader = async (address) => {
  const client = createPublicClient({ transport: http(NETWORK.rpc, { timeout: 10_000, retryCount: 1 }) });
  const id = await client.getChainId();
  if (id !== NETWORK.id) throw new Error(`the RPC is chain ${id}, expected ${NETWORK.id}`);
  return client.getCode({ address });
};

/** Checks one address against the pinned builds. */
export async function check(input: string, read: CodeReader = readCodeFromRpc): Promise<Result> {
  if (!isAddress(input, { strict: false })) return { status: "invalid-address", input };
  const address = getAddress(input.toLowerCase());
  const code = await read(address);
  if (!code || code === "0x") {
    const known = BUILDS.find((b) => b.address.toLowerCase() === address.toLowerCase());
    return known ? { status: "changed-code", address, build: known } : { status: "no-code", address };
  }
  const known = BUILDS.find((b) => b.address.toLowerCase() === address.toLowerCase());
  if (known) {
    if (!sameCode(code, known)) return { status: "changed-code", address, build: known };
    const problems = wrongSlots(code, known);
    return problems.length ? { status: "wrong-slots", address, build: known, problems } : { status: "krypteia-contract", address, build: known };
  }
  const build = identify(code);
  return build ? { status: "same-code-other-address", address, build } : { status: "other-contract", address };
}

/** Checks every pinned deployment. */
export async function checkAll(read: CodeReader = readCodeFromRpc): Promise<Result[]> {
  return Promise.all(BUILDS.map((b) => check(b.address, read)));
}
