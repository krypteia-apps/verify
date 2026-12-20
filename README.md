# Krypteia verify

Checks that the Krypteia contracts on Robinhood Chain are the code of the published source in
[krypteia-apps/contracts](https://github.com/krypteia-apps/contracts), without a Solidity build.

A contract address alone proves nothing: anyone can deploy a contract that looks like the pool. This check reads the code at the
address and compares it with a pinned build.

What it checks, for each Krypteia contract:

1. **Code.** The runtime bytecode at the address is read from the RPC of Robinhood Chain mainnet (4663).
2. **Mask.** The parts that differ between a build and a deployment are zeroed: the immutable slots, the library link slots and the
   metadata trailer.
3. **Build.** The length and the SHA-256 of the result are compared with the pinned build in `src/builds.json`.
4. **Slots.** The immutable and link slots are read and compared with the expected addresses: the pool's verifier, the adapter's
   `PoolManager`, the registry's ERC-6538 registry and ERC-5564 announcer, and the three Poseidon libraries.

`src/builds.json` is generated from a build of the contracts repository with `scripts/build-pins.mjs`. The same comparison
against a fresh build is `npm run reproduce` in the contracts repository.

## Run

```bash
npm ci
npx tsx src/cli.ts              # every Krypteia contract
npx tsx src/cli.ts <address>    # one address
```

Set `RPC_URL` to use another Robinhood Chain RPC. The script refuses an RPC that is not chain 4663.

| Exit code | Meaning |
| ---: | :--- |
| 0 | Everything checked is the published source |
| 1 | Something is not: no contract at the address, other code, a wrong slot value, or the code of a Krypteia contract at another address |
| 2 | Bad input (not an address) or the network could not be read |

```
$ npx tsx src/cli.ts
chain     4663  (https://rpc.mainnet.chain.robinhood.com)
match     ShieldedPool     0x0D8309714E714CdEe4219aeDe1293F5108Ae406A  https://robinhoodchain.blockscout.com/address/0x0D83...
match     UniswapAdapter   0x35A4D9B00BE28152B9EF43EAd962DfDCD222d6C9  ...
match     StealthRegistry  0x152D29bFE68832C12004E722Ad155198CB69E0c1  ...
match     Groth16Verifier  0x0d08FE76e404C8b2F505d75b0cFAB2eb1964067F  ...

Every contract checked is the published source.
```

An address with no code, a contract that is not a Krypteia contract and a copy of a Krypteia contract at another address are each
reported in plain words.

## Use as a library

```ts
import { identify, sameCode, BUILDS } from "./src/verify.ts";

sameCode(code, BUILDS[0]); // code: the hex string from eth_getCode
identify(code);            // the build the code belongs to, or undefined
```

## Develop

```bash
npm run typecheck
npm test
```

## Related

- [contracts](https://github.com/krypteia-apps/contracts): the source these checks compare against
- [interfaces](https://github.com/krypteia-apps/interfaces): ABIs and addresses
- [circuits](https://github.com/krypteia-apps/circuits): the circuit and the trusted setup behind the verifier

## License

MIT
