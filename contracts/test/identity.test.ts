import { describe, it, expect } from 'vitest';
import {
  CompactTypeBytes,
  CompactTypeVector,
  persistentHash,
} from '@midnight-ntwrk/compact-runtime';
import { DOMAIN } from '@nokto-protocol/schema';
import { pureCircuits } from '../managed/identity-harness/contract/index.js';

const key = (n: number) => {
  const a = new Uint8Array(32);
  a[31] = n;
  return a;
};

const hex = (u: Uint8Array) => Buffer.from(u).toString('hex');

describe('derived identity', () => {
  it('is deterministic for the same secret', () => {
    expect(pureCircuits.deriveIdentity(key(1))).toEqual(pureCircuits.deriveIdentity(key(1)));
  });

  it('differs for different secrets', () => {
    expect(pureCircuits.deriveIdentity(key(1))).not.toEqual(pureCircuits.deriveIdentity(key(2)));
  });

  it('is sensitive to every byte of the secret', () => {
    // A derivation that ignored part of the secret would let two holders share
    // an identity — and the vault gates withdrawal on exactly this value.
    const base = hex(pureCircuits.deriveIdentity(new Uint8Array(32)));
    for (let pos = 0; pos < 32; pos++) {
      const sk = new Uint8Array(32);
      sk[pos] = 0xff;
      expect(hex(pureCircuits.deriveIdentity(sk)), `byte ${pos} ignored`).not.toBe(base);
    }
  });

  it('matches the domain separator the schema publishes', () => {
    // Computed independently of the circuit. If the circuit's domain string
    // ever drifts from DOMAIN.identity, every identity silently changes.
    const sk = key(7);
    const domain = new Uint8Array(32);
    for (let i = 0; i < DOMAIN.identity.length; i++) {
      domain[i] = DOMAIN.identity.charCodeAt(i);
    }
    const expected = persistentHash(
      new CompactTypeVector(2, new CompactTypeBytes(32)),
      [domain, sk],
    );
    expect(pureCircuits.deriveIdentity(sk)).toEqual(expected);
  });

  it('is not the identity function — the secret is not recoverable from it', () => {
    const sk = key(3);
    expect(hex(pureCircuits.deriveIdentity(sk))).not.toBe(hex(sk));
  });
});
