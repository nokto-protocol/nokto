import { Buffer } from 'node:buffer';
import { NodeZkConfigProvider } from '@midnight-ntwrk/midnight-js-node-zk-config-provider';
import { httpClientProofProvider } from '@midnight-ntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnight-ntwrk/midnight-js-indexer-public-data-provider';
import { levelPrivateStateProvider } from '@midnight-ntwrk/midnight-js-level-private-state-provider';
import { setNetworkId } from '@midnight-ntwrk/midnight-js-network-id';
import type { WalletFacade } from '@midnight-ntwrk/wallet-sdk-facade';
import {
  INDEXER_HTTP,
  INDEXER_WS,
  NETWORK_ID,
  PROOF_SERVER_URL,
  type buildKeysFromSeed,
} from './wallet.js';

setNetworkId(NETWORK_ID as never);

/**
 * Bridge the wallet to the shape midnight-js expects.
 *
 * Balancing, signing, and submission all stay inside the wallet — the providers
 * only hand it work. Nothing here holds a key.
 */
export function buildProviders(
  wallet: WalletFacade,
  keys: ReturnType<typeof buildKeysFromSeed>,
  zkConfigPath: string,
  stateDir: string,
  /** Scopes the local state store, so two accounts cannot read each other's. */
  accountId: string,
) {
  const zkConfigProvider = new NodeZkConfigProvider(zkConfigPath);

  return {
    privateStateProvider: levelPrivateStateProvider({
      privateStateStoreName: stateDir,
      // Encrypts the local private-state store. Devnet-only and not a secret:
      // this store holds throwaway keys generated for a local run, and the file
      // never leaves this machine. A real deployment supplies a real password.
      privateStoragePasswordProvider: () => 'nokto-devnet-local-only-store',
      accountId,
    }),
    publicDataProvider: indexerPublicDataProvider(INDEXER_HTTP, INDEXER_WS),
    zkConfigProvider,
    // The beta line resolves verifier keys through the zk config provider, so
    // the proof provider needs it rather than a bare URL.
    proofProvider: httpClientProofProvider(PROOF_SERVER_URL),

    walletProvider: {
      getCoinPublicKey: () => keys.shieldedSecretKeys.coinPublicKey,
      getEncryptionPublicKey: () => keys.shieldedSecretKeys.encryptionPublicKey,
      async balanceTx(tx: unknown, ttl?: Date) {
        const balanced = await wallet.balanceUnboundTransaction(
          tx as never,
          { shieldedSecretKeys: keys.shieldedSecretKeys, dustSecretKey: keys.dustSecretKey },
          { ttl: ttl ?? new Date(Date.now() + 60 * 60 * 1000) },
        );
        const signed = await wallet.signUnboundTransaction(balanced as never, (p: Uint8Array) =>
          keys.unshieldedKeystore.signData(p),
        );
        return (await wallet.finalizeTransaction(signed as never)) as never;
      },
    },

    midnightProvider: {
      submitTx: (tx: unknown) => wallet.submitTransaction(tx as never),
    },
  };
}

export const hexToBytes = (h: string): Uint8Array => {
  const s = h.startsWith('0x') ? h.slice(2) : h;
  return Uint8Array.from(Buffer.from(s, 'hex'));
};
export const bytesToHex = (b: Uint8Array): string => Buffer.from(b).toString('hex');
