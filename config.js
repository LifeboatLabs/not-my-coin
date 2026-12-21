/* Where Not My Coin asks its questions about Solana. It tries these free servers in order.
   They answer web pages, but may refuse to search for all of a developer's coins. (Solana's own free server refuses web pages completely.)
   For the public site, put your helper's address here on its own and set helper to true (see worker/README.md).
   Never put a key in this file: anyone can read it. */
window.NMC_CONFIG = {
  rpc: ['https://solana-rpc.publicnode.com', 'https://solana.leorpc.com/?api_key=FREE'],
  helper: false
};
