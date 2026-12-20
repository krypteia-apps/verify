export const NETWORK = {
  id: 4663,
  name: "Robinhood Chain",
  rpc: process.env.RPC_URL ?? "https://rpc.mainnet.chain.robinhood.com",
  explorer: "https://robinhoodchain.blockscout.com",
} as const;
