/* Where Not My Coin asks its questions about Solana, in order.
   The first is our helper (see worker/README.md), which can list all of a developer's coins. The others are free public servers,
   used if the helper is busy: they can check a coin or an amount, but usually won't list coins.
   Never put a key in this file: anyone can read it. */
window.NMC_CONFIG = {
  rpc: ['https://not-my-coin.lifeboatlabs.workers.dev/', 'https://solana-rpc.publicnode.com', 'https://solana.leorpc.com/?api_key=FREE'],
  helper: true
};
