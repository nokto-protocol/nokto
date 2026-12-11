import { Buffer } from 'node:buffer';
import { NodeZkConfigProvider } from '@midnightntwrk/midnight-js-node-zk-config-provider';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import {
  createLedger9MidnightProvider,
  createLedger9WalletProvider,
} from '@midnightntwrk/midnight-js-types';
import type { WalletFacade } from '@midnightntwrk/wallet-sdk-facade';
import {
  INDEXER_HTTP,
  INDEXER_WS,
  NETWORK_ID,
  PROOF_SERVER_URL,
  type buildKeysFromSeed,
} from './wallet.js';

/**
 * Bridge the wallet to the shape midnight-js expects.
 *
 * Balancing, signing, and submission all stay inside the wallet — the providers
 * only hand it work. Nothing here holds a key.
 *
 * Ledger 9 only: the account contract is compiled for compact-runtime 0.22.0,
 * which deploys on ledger 9. Transactions cross between Midnight.js and the
 * wallet as bytes, because each side seals its own transaction handle.
 *
 * `K` is the contract's provable circuit ids, so the zk config provider is
 * typed for the contract the providers will deploy.
 */
export function buildProviders<K extends string>(
  wallet: WalletFacade,
  keys: ReturnType<typeof buildKeysFromSeed>,
  zkConfigPath: string,
  stateDir: string,
  /** Scopes the local state store, so two accounts cannot read each other's. */
  accountId: string,
) {
  const zkConfigProvider = new NodeZkConfigProvider<K>(zkConfigPath);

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
    // Midnight.js 6 resolves verifier keys through the zk config provider, so
    // the proof provider takes it alongside the URL, in one options object.
    proofProvider: httpClientProofProvider({ url: PROOF_SERVER_URL, zkConfigProvider }),

    walletProvider: createLedger9WalletProvider({
      getCoinPublicKey: () => keys.shieldedSecretKeys.coinPublicKey,
      getEncryptionPublicKey: () => keys.shieldedSecretKeys.encryptionPublicKey,
      async balanceTx(tx, ttl) {
        // The facade holds the keys it was started with; balancing takes none.
        const recipe = await wallet.balanceUnboundTransaction(
          wallet.adoptTransaction(tx.serialize(), 'Unbound'),
          { ttl: ttl ?? new Date(Date.now() + 60 * 60 * 1000) },
        );
        const signed = await wallet.signRecipe(recipe, keys.unshieldedKeystore.signDataAsync);
        return wallet.finalizeRecipe(signed);
      },
    }),

    midnightProvider: createLedger9MidnightProvider((tx) =>
      wallet.submitTransaction(wallet.adoptTransaction(tx.serialize(), 'Finalized')),
    ),

    // Midnight.js 6 has no global network id: it is carried on the provider set.
    config: { networkId: NETWORK_ID, ttlSeconds: 60 * 60 },
  };
}

export const hexToBytes = (h: string): Uint8Array => {
  const s = h.startsWith('0x') ? h.slice(2) : h;
  return Uint8Array.from(Buffer.from(s, 'hex'));
};
export const bytesToHex = (b: Uint8Array): string => Buffer.from(b).toString('hex');
