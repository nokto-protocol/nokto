import WebSocket from 'ws';
(globalThis as any).WebSocket = WebSocket;

import { HDWallet, Roles, type WalletSeeds } from '@midnightntwrk/wallet-sdk-hd';
import {
  WalletEntrySchema,
  WalletFacade,
  type DefaultConfiguration,
} from '@midnightntwrk/wallet-sdk-facade';
import { ShieldedWallet } from '@midnightntwrk/wallet-sdk-shielded';
import {
  PublicKey,
  UnshieldedWallet,
  createKeystore,
} from '@midnightntwrk/wallet-sdk-unshielded-wallet';
import { DustWallet } from '@midnightntwrk/wallet-sdk-dust-wallet';
import { InMemoryTransactionHistoryStorage } from '@midnightntwrk/wallet-sdk-abstractions';
import * as ledger from '@midnightntwrk/ledger-v9';

/**
 * Devnet wiring. Local only — every endpoint here is a container on this
 * machine, and the genesis seed below is the dev preset's, not a secret.
 */
export const NETWORK_ID = 'undeployed';
export const NODE_URL = 'ws://localhost:9944';
export const PROOF_SERVER_URL = 'http://localhost:6300';
// The /api/v4 path was read in the indexer source at tag v4.4.101: api.rs nests
// the v4 app at "/api/v4", and api/v4.rs routes "/graphql" (POST) and
// "/graphql/ws" (GET). Source-read only; no indexer has been run against this code.
export const INDEXER_HTTP = 'http://localhost:8088/api/v4/graphql';
export const INDEXER_WS = 'ws://localhost:8088/api/v4/graphql/ws';

/** The dev preset pre-mints NIGHT to the wallet derived from this seed. */
export const GENESIS_SEED_HEX =
  '0000000000000000000000000000000000000000000000000000000000000001';

export function buildKeysFromSeed(seed: Uint8Array) {
  const hd = HDWallet.fromSeed(seed);
  if (hd.type !== 'seedOk') throw new Error(`HDWallet.fromSeed failed: ${hd.type}`);
  const derived = hd.hdWallet
    .selectAccount(0)
    .selectRoles([Roles.Zswap, Roles.NightExternal, Roles.Dust] as const)
    .deriveKeysAt(0);
  if (derived.type !== 'keysDerived') throw new Error(`deriveKeysAt failed: ${derived.type}`);
  hd.hdWallet.clear();
  const k = derived.keys as Record<number, Uint8Array>;
  // The wallets start from seeds, not key objects: each ledger version derives
  // its own keys from them. The v9 keys are kept for the provider's public keys.
  const seeds: WalletSeeds = {
    shielded: k[Roles.Zswap]!,
    unshielded: k[Roles.NightExternal]!,
    dust: k[Roles.Dust]!,
  };
  return {
    seeds,
    shieldedSecretKeys: ledger.ZswapSecretKeys.fromSeed(seeds.shielded),
    unshieldedKeystore: createKeystore({ kind: 'schnorr', secret: seeds.unshielded }, NETWORK_ID),
  };
}

/**
 * `additionalFeeOverhead` keeps the fee non-zero on an idle devnet, so a spend
 * is not rejected as NotNormalized. Pass it for a wallet that SPENDS.
 */
export function buildConfiguration(additionalFeeOverhead?: bigint): DefaultConfiguration {
  const costParameters: DefaultConfiguration['costParameters'] = { feeBlocksMargin: 5 };
  if (additionalFeeOverhead !== undefined) {
    costParameters.additionalFeeOverhead = additionalFeeOverhead;
  }
  return {
    networkId: NETWORK_ID,
    costParameters,
    relayURL: new URL(NODE_URL),
    provingServerUrl: new URL(PROOF_SERVER_URL),
    indexerClientConnection: { indexerHttpUrl: INDEXER_HTTP, indexerWsUrl: INDEXER_WS },
    txHistoryStorage: new InMemoryTransactionHistoryStorage(WalletEntrySchema),
  };
}

export async function initWallet(
  configuration: DefaultConfiguration,
  keys: ReturnType<typeof buildKeysFromSeed>,
): Promise<WalletFacade> {
  const wallet = await WalletFacade.init({
    configuration,
    shielded: (cfg) => ShieldedWallet(cfg).startWithSeed(keys.seeds.shielded),
    unshielded: (cfg) =>
      UnshieldedWallet(cfg).startWithPublicKey(PublicKey.fromKeyStore(keys.unshieldedKeystore)),
    dust: (cfg) =>
      DustWallet(cfg).startWithSeed(
        keys.seeds.dust,
        ledger.LedgerParameters.initialParameters().dust,
      ),
  });
  await wallet.start(keys.seeds);
  return wallet;
}
