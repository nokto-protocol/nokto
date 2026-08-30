import WebSocket from 'ws';
(globalThis as any).WebSocket = WebSocket;

import { HDWallet, Roles } from '@midnight-ntwrk/wallet-sdk-hd';
import {
  WalletEntrySchema,
  WalletFacade,
  type DefaultConfiguration,
} from '@midnight-ntwrk/wallet-sdk-facade';
import { ShieldedWallet } from '@midnight-ntwrk/wallet-sdk-shielded';
import {
  PublicKey,
  UnshieldedWallet,
  createKeystore,
} from '@midnight-ntwrk/wallet-sdk-unshielded-wallet';
import { DustWallet } from '@midnight-ntwrk/wallet-sdk-dust-wallet';
import { InMemoryTransactionHistoryStorage } from '@midnight-ntwrk/wallet-sdk-abstractions';
import * as ledger from '@midnight-ntwrk/ledger-v8';

/**
 * Devnet wiring. Local only — every endpoint here is a container on this
 * machine, and the genesis seed below is the dev preset's, not a secret.
 */
export const NETWORK_ID = 'undeployed';
export const NODE_URL = 'ws://localhost:9944';
export const PROOF_SERVER_URL = 'http://localhost:6300';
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
  return {
    shieldedSecretKeys: ledger.ZswapSecretKeys.fromSeed(k[Roles.Zswap]!),
    dustSecretKey: ledger.DustSecretKey.fromSeed(k[Roles.Dust]!),
    unshieldedKeystore: createKeystore(k[Roles.NightExternal]!, NETWORK_ID),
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
    shielded: (cfg) => ShieldedWallet(cfg).startWithSecretKeys(keys.shieldedSecretKeys),
    unshielded: (cfg) =>
      UnshieldedWallet(cfg).startWithPublicKey(PublicKey.fromKeyStore(keys.unshieldedKeystore)),
    dust: (cfg) =>
      DustWallet(cfg).startWithSecretKey(
        keys.dustSecretKey,
        ledger.LedgerParameters.initialParameters().dust,
      ),
  });
  await wallet.start(keys.shieldedSecretKeys, keys.dustSecretKey);
  return wallet;
}
