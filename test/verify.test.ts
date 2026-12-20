import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { bytesToHex, getAddress, type Hex } from "viem";
import { check, type CodeReader } from "../src/check.ts";
import { BUILDS, identify, sameCode, wrongSlots, type Build } from "../src/verify.ts";

// A small fake contract: 64 bytes, one immutable slot at 8..40 (an address in its last 20 bytes), a metadata trailer at the end.
const IMM = "0x1111111111111111111111111111111111111111";
const base = Uint8Array.from({ length: 64 }, (_, i) => (i * 7 + 3) & 0xff);
const masks = [[8, 32], [54, 10]];
const masked = base.slice();
for (const [s, l] of masks) masked.fill(0, s, s + l);
const build: Build = {
  name: "Fake",
  address: "0x2222222222222222222222222222222222222222",
  runtimeLength: 64,
  masks,
  maskedSha256: createHash("sha256").update(masked).digest("hex"),
  immutables: [{ start: 8, length: 32, value: IMM }],
  links: [],
};
function deployed(imm = IMM): Hex {
  const b = base.slice();
  b.fill(0, 8, 40);
  b.set(Buffer.from(imm.slice(2), "hex"), 20);
  b.fill(0xee, 54, 64); // another metadata hash
  return bytesToHex(b);
}

const reader = (map: Record<string, Hex | undefined>): CodeReader => async (a) => map[a.toLowerCase()];

test("the pinned builds are the four deployed contracts", () => {
  assert.deepEqual(BUILDS.map((b) => b.name), ["ShieldedPool", "UniswapAdapter", "StealthRegistry", "Groth16Verifier"]);
  for (const b of BUILDS) {
    assert.equal(b.address, getAddress(b.address), b.name);
    assert.match(b.maskedSha256, /^[0-9a-f]{64}$/);
    for (const [s, l] of b.masks) assert.ok(s >= 0 && s + l <= b.runtimeLength, `${b.name} mask ${s}`);
    for (const s of [...b.immutables, ...b.links]) assert.match(s.value, /^0x[0-9a-f]{40}$/);
  }
});

test("a deployment passes whatever the metadata trailer is", () => {
  assert.ok(sameCode(deployed(), build));
  assert.deepEqual(wrongSlots(deployed(), build), []);
});

test("empty, missing, shortened and tampered code do not pass", () => {
  assert.equal(sameCode(undefined, build), false);
  assert.equal(sameCode("0x", build), false);
  assert.equal(sameCode(deployed().slice(0, -2) as Hex, build), false);
  const t = Uint8Array.from(Buffer.from(deployed().slice(2), "hex"));
  t[2] ^= 1;
  assert.equal(sameCode(bytesToHex(t), build), false);
});

test("a wrong value in an immutable slot is reported, not ignored", () => {
  const code = deployed("0x3333333333333333333333333333333333333333");
  assert.ok(sameCode(code, build));
  assert.equal(wrongSlots(code, build).length, 1);
});

test("a real pinned build does not match zeros or another build's length", () => {
  assert.equal(identify("0x"), undefined);
  assert.equal(identify(bytesToHex(new Uint8Array(BUILDS[0].runtimeLength))), undefined);
});

test("an invalid address is reported without reading the chain", async () => {
  const r = await check("0x123", async () => assert.fail("must not read"));
  assert.equal(r.status, "invalid-address");
});

test("an address with no code is reported", async () => {
  const r = await check("0x0000000000000000000000000000000000000001", reader({}));
  assert.equal(r.status, "no-code");
});

test("a pinned address with no code is reported as changed", async () => {
  const r = await check(BUILDS[0].address, reader({}));
  assert.equal(r.status, "changed-code");
});

test("other code at a pinned address is reported as changed", async () => {
  const r = await check(BUILDS[1].address, reader({ [BUILDS[1].address.toLowerCase()]: "0x6001600155" }));
  assert.equal(r.status, "changed-code");
});

test("an unknown contract is reported", async () => {
  const r = await check("0x0000000000000000000000000000000000000002", reader({ "0x0000000000000000000000000000000000000002": "0x6001600155" }));
  assert.equal(r.status, "other-contract");
});

test("the RPC failing is an error, not a verdict", async () => {
  await assert.rejects(check(BUILDS[0].address, async () => { throw new Error("down"); }));
});

test("a lowercase address is accepted", async () => {
  const r = await check(BUILDS[0].address.toLowerCase(), reader({}));
  assert.equal(r.status, "changed-code");
});
