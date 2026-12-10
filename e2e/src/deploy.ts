import { Buffer } from 'node:buffer';
import { deployContract } from '@midnightntwrk/midnight-js-contracts';
import * as CompiledContract from '@midnightntwrk/compact-js/effect/CompiledContract';
import type { Contract as CompactContract } from '@midnightntwrk/compact-js/effect/Contract';
import { Contract } from '../../contracts/managed/account-zk/contract/index.js';
import { MidnightBech32m } from '@midnightntwrk/wallet-sdk-address-format';
import { NETWORK_ID, buildConfiguration, buildKeysFromSeed, initWallet } from './wallet.js';
import { buildProviders } from './providers.js';
import { accountWitnesses, emptyPrivateState, sk } from './witnesses.js';

const ZK_CONFIG = new URL('../../contracts/managed/account-zk', import.meta.url).pathname;
const ADMIN = sk(90);

async function main() {
  const seedHex = process.env.DEPLOYER_SEED;
  if (!seedHex) throw new Error('set DEPLOYER_SEED (see: pnpm --filter @nokto-protocol/e2e setup)');

  const keys = buildKeysFromSeed(Uint8Array.from(Buffer.from(seedHex, 'hex')));
  const wallet = await initWallet(buildConfiguration(300_000_000_000_000n), keys);
  const synced = await wallet.waitForSyncedState();
  console.log('wallet synced');

  const accountId = MidnightBech32m.encode(NETWORK_ID, synced.unshielded.address).asString();
  const providers = buildProviders<CompactContract.ProvableCircuitId<Contract>>(
    wallet,
    keys,
    ZK_CONFIG,
    '.nokto-e2e-state',
    accountId,
  );

  // midnight-js takes a CompiledContract binding, not a raw contract instance:
  // the witnesses and the compiled assets are supplied as context.
  const compiledContract = CompiledContract.make('nokto-account', Contract).pipe(
    CompiledContract.withWitnesses(accountWitnesses),
    CompiledContract.withCompiledFileAssets(ZK_CONFIG),
  );

  console.log('deploying account contract (this proves AND submits)...');
  const started = Date.now();
  const deployed = await deployContract(providers, {
    compiledContract,
    privateStateId: 'nokto-account',
    initialPrivateState: emptyPrivateState(ADMIN),
  });

  const address = deployed.deployTxData.public.contractAddress;
  console.log(`deployed in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  console.log(`CONTRACT_ADDRESS=${address}`);

  await wallet.stop();
  process.exit(0);
}

main().catch((e) => {
  console.error('fatal:', e);
  process.exit(1);
});
