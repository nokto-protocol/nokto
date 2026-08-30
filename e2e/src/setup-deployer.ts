import { Buffer } from 'node:buffer';
import { generateRandomSeed } from '@midnight-ntwrk/wallet-sdk-hd';
import type { CombinedTokenTransfer, UtxoWithMeta } from '@midnight-ntwrk/wallet-sdk-facade';
import * as ledger from '@midnight-ntwrk/ledger-v8';
import {
  MidnightBech32m,
  UnshieldedAddress,
} from '@midnight-ntwrk/wallet-sdk-address-format';
import { firstValueFrom } from 'rxjs';
import { filter, timeout } from 'rxjs/operators';
import {
  GENESIS_SEED_HEX,
  NETWORK_ID,
  buildConfiguration,
  buildKeysFromSeed,
  initWallet,
} from './wallet.js';

const FUND_AMOUNT = 10_000_000_000n; // 10,000 NIGHT in micro-NIGHT
const WAIT_MS = 180_000;

async function main() {
  const NIGHT = ledger.nativeToken().raw;

  const deployerSeed = generateRandomSeed();
  const deployerSeedHex = Buffer.from(deployerSeed).toString('hex');
  const deployer = buildKeysFromSeed(deployerSeed);

  console.log('initialising deployer wallet...');
  const deployerWallet = await initWallet(buildConfiguration(), deployer);
  const init = await deployerWallet.waitForSyncedState();
  const address = MidnightBech32m.encode(NETWORK_ID, init.unshielded.address).asString();
  console.log(`deployer address: ${address}`);

  console.log('funding from genesis...');
  const genesis = buildKeysFromSeed(Buffer.from(GENESIS_SEED_HEX, 'hex'));
  const genesisWallet = await initWallet(buildConfiguration(300_000_000_000_000n), genesis);
  await genesisWallet.waitForSyncedState();

  const recipient = MidnightBech32m.parse(address).decode(UnshieldedAddress, NETWORK_ID);
  const outputs: CombinedTokenTransfer[] = [
    { type: 'unshielded', outputs: [{ type: NIGHT, receiverAddress: recipient, amount: FUND_AMOUNT }] },
  ];
  const recipe = await genesisWallet.transferTransaction(
    outputs,
    { shieldedSecretKeys: genesis.shieldedSecretKeys, dustSecretKey: genesis.dustSecretKey },
    { ttl: new Date(Date.now() + 60 * 60 * 1000), payFees: true },
  );
  const signed = await genesisWallet.signRecipe(recipe, (p) =>
    genesis.unshieldedKeystore.signData(p),
  );
  const fundTx = await genesisWallet.submitTransaction(await genesisWallet.finalizeRecipe(signed));
  console.log(`fund tx: ${fundTx}`);
  await genesisWallet.stop();

  console.log('waiting for NIGHT...');
  let night = 0n;
  try {
    const funded = await firstValueFrom(
      deployerWallet.state().pipe(
        filter((s) => (s.unshielded.balances[NIGHT] ?? 0n) >= FUND_AMOUNT),
        timeout(WAIT_MS),
      ),
    );
    night = funded.unshielded.balances[NIGHT] ?? 0n;
  } catch {
    night = (await deployerWallet.waitForSyncedState()).unshielded.balances[NIGHT] ?? 0n;
  }
  console.log(`NIGHT: ${Number(night) / 1_000_000}`);

  // DUST pays for transactions, and it only accrues from registered NIGHT.
  const fresh = await deployerWallet.waitForSyncedState();
  const utxos: readonly UtxoWithMeta[] = fresh.unshielded.availableCoins.filter(
    (c) => c.utxo.type === NIGHT && c.meta.registeredForDustGeneration === false,
  );
  console.log(`registering ${utxos.length} NIGHT utxo(s) for DUST...`);
  if (utxos.length === 0) {
    console.error('no NIGHT utxos to register');
    await deployerWallet.stop();
    process.exit(1);
  }
  const reg = await deployerWallet.registerNightUtxosForDustGeneration(
    utxos,
    deployer.unshieldedKeystore.getPublicKey(),
    (p) => deployer.unshieldedKeystore.signData(p),
  );
  console.log(`dust registration tx: ${await deployerWallet.submitTransaction(await deployerWallet.finalizeRecipe(reg))}`);

  let dust = 0n;
  try {
    const s = await firstValueFrom(
      deployerWallet.state().pipe(filter((x) => x.dust.balance(new Date()) > 0n), timeout(WAIT_MS)),
    );
    dust = s.dust.balance(new Date());
  } catch {
    console.log('note: DUST still 0 — it accrues as blocks are produced');
  }

  console.log('='.repeat(60));
  console.log(`DEPLOYER_SEED=${deployerSeedHex}`);
  console.log(`address: ${address}`);
  console.log(`NIGHT:   ${Number(night) / 1_000_000}`);
  console.log(`DUST:    ${dust}`);
  console.log('='.repeat(60));

  await deployerWallet.stop();
  process.exit(0);
}

main().catch((e) => {
  console.error('fatal:', e);
  process.exit(1);
});
