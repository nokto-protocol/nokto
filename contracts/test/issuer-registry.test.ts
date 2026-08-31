import { describe, it, expect } from 'vitest';
import { AssuranceTier } from '@nokto-protocol/schema';
import { Contract, ledger, pureCircuits } from '../managed/issuer-registry/contract/index.js';
import { Sim } from './support/sim.js';

type PS = { sk: Uint8Array };

const key = (n: number) => {
  const a = new Uint8Array(32);
  a[31] = n;
  return a;
};
const ADMIN = key(1);
const STRANGER = key(9);

// A Jubjub verifying key is a point; these stand in for one.
const KEY_X = 7n;
const KEY_Y = 11n;

const witnesses = {
  secretKey: ({ privateState }: any): [PS, Uint8Array] => [privateState, privateState.sk],
};

const deploy = (sk: Uint8Array = ADMIN) =>
  Sim.deploy<PS>(new Contract(witnesses), ledger, { sk });

describe('issuer registry — registration', () => {
  it('lets the admin register an issuer at a tier', async () => {
    const r = await deploy();
    await r.call('registerIssuer', KEY_X, KEY_Y, BigInt(AssuranceTier.IssuerAttested));

    expect(r.ledger().issuers.size()).toBe(1n);
    const keyId = pureCircuits.issuerKeyId(KEY_X, KEY_Y);
    const rec = r.ledger().issuers.lookup(keyId);
    expect(rec.tier).toBe(BigInt(AssuranceTier.IssuerAttested));
    expect(rec.active).toBe(true);
    expect(rec.key.x).toBe(KEY_X);
    expect(rec.key.y).toBe(KEY_Y);
  });

  it('rejects a caller who cannot produce the admin secret', async () => {
    const r = await deploy();
    r.as({ sk: STRANGER });

    await expect(r.attempt('registerIssuer', KEY_X, KEY_Y, 1n)).rejects.toThrow(/not authorized/);
    expect(r.ledger().issuers.size()).toBe(0n);
  });

  it('rejects an out-of-range tier', async () => {
    const r = await deploy();
    for (const bad of [0n, 4n, 255n]) {
      await expect(r.attempt('registerIssuer', KEY_X, KEY_Y, bad)).rejects.toThrow(/invalid tier/);
    }
    expect(r.ledger().issuers.size()).toBe(0n);
  });

  it('accepts every tier the schema defines, and nothing else', async () => {
    const r = await deploy();
    for (const tier of Object.values(AssuranceTier)) {
      await r.call('registerIssuer', KEY_X + BigInt(tier), KEY_Y, BigInt(tier));
    }
    expect(r.ledger().issuers.size()).toBe(BigInt(Object.values(AssuranceTier).length));
  });
});

describe('issuer registry — key identity', () => {
  it('binds the key id to BOTH coordinates', async () => {
    // Hashing only X would collide a point with its negation, letting one
    // registration answer for two distinct keys.
    expect(pureCircuits.issuerKeyId(KEY_X, KEY_Y)).not.toEqual(
      pureCircuits.issuerKeyId(KEY_X, KEY_Y + 1n),
    );
    expect(pureCircuits.issuerKeyId(KEY_X, KEY_Y)).not.toEqual(
      pureCircuits.issuerKeyId(KEY_X + 1n, KEY_Y),
    );
  });

  it('registers two points sharing an X as distinct issuers', async () => {
    const r = await deploy();
    await r.call('registerIssuer', KEY_X, KEY_Y, 1n);
    await r.call('registerIssuer', KEY_X, KEY_Y + 1n, 3n);

    expect(r.ledger().issuers.size()).toBe(2n);
    expect(r.ledger().issuers.lookup(pureCircuits.issuerKeyId(KEY_X, KEY_Y)).tier).toBe(1n);
    expect(r.ledger().issuers.lookup(pureCircuits.issuerKeyId(KEY_X, KEY_Y + 1n)).tier).toBe(3n);
  });
});

describe('issuer registry — revocation', () => {
  it('deactivates without forgetting the key', async () => {
    // The record is kept so an already-recorded claim stays auditable; only
    // future claims are refused.
    const r = await deploy();
    await r.call('registerIssuer', KEY_X, KEY_Y, 1n);
    const keyId = pureCircuits.issuerKeyId(KEY_X, KEY_Y);

    await r.call('revokeIssuer', keyId);

    const rec = r.ledger().issuers.lookup(keyId);
    expect(rec.active).toBe(false);
    expect(rec.key.x).toBe(KEY_X);
    expect(rec.tier).toBe(1n);
    expect(r.ledger().issuers.size()).toBe(1n);
  });

  it('rejects revocation by a non-admin', async () => {
    const r = await deploy();
    await r.call('registerIssuer', KEY_X, KEY_Y, 1n);
    const keyId = pureCircuits.issuerKeyId(KEY_X, KEY_Y);

    r.as({ sk: STRANGER });
    await expect(r.attempt('revokeIssuer', keyId)).rejects.toThrow(/not authorized/);
    expect(r.ledger().issuers.lookup(keyId).active).toBe(true);
  });

  it('rejects revoking an unknown issuer', async () => {
    const r = await deploy();
    await expect(r.attempt('revokeIssuer', key(200))).rejects.toThrow(/unknown issuer/);
  });

  it('a revoked issuer cannot be silently re-registered at a stronger tier', async () => {
    // Re-registration must be an explicit reinstate, not a side effect of
    // calling registerIssuer again — otherwise revocation means nothing.
    const r = await deploy();
    await r.call('registerIssuer', KEY_X, KEY_Y, 3n);
    const keyId = pureCircuits.issuerKeyId(KEY_X, KEY_Y);
    await r.call('revokeIssuer', keyId);

    await expect(r.attempt('registerIssuer', KEY_X, KEY_Y, 1n)).rejects.toThrow(/already registered/);
    expect(r.ledger().issuers.lookup(keyId).active).toBe(false);
  });
});
