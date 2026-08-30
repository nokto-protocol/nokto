import { describe, it, expect } from 'vitest';
import {
  CompactTypeField,
  CompactTypeVector,
  jubjubSchnorrSign,
  jubjubSchnorrVerifyingKey,
  sampleJubjubSchnorrSk,
} from '@midnight-ntwrk/compact-runtime';
import { pureCircuits } from './managed/sig_probe/contract/index.js';

// Task 1 Step 5 — in-circuit Schnorr verification of an off-chain signature.
const MSG_TYPE = new CompactTypeVector(3, CompactTypeField);

describe('jubjubSchnorrVerify (in-circuit)', () => {
  it('accepts a signature produced off-chain by the runtime', () => {
    const sk = sampleJubjubSchnorrSk();
    const vk = jubjubSchnorrVerifyingKey(sk);
    const msg = [1n, 2n, 3n];

    const sig = jubjubSchnorrSign(MSG_TYPE, msg, sk);

    expect(pureCircuits.verifySig(msg, sig, vk)).toBe(true);
  });

  it('rejects a tampered message', () => {
    const sk = sampleJubjubSchnorrSk();
    const vk = jubjubSchnorrVerifyingKey(sk);
    const sig = jubjubSchnorrSign(MSG_TYPE, [1n, 2n, 3n], sk);

    expect(pureCircuits.verifySig([1n, 2n, 4n], sig, vk)).toBe(false);
  });

  it('rejects a signature from a different key', () => {
    const skA = sampleJubjubSchnorrSk();
    const skB = sampleJubjubSchnorrSk();
    const msg = [7n, 8n, 9n];
    const sig = jubjubSchnorrSign(MSG_TYPE, msg, skA);

    expect(pureCircuits.verifySig(msg, sig, jubjubSchnorrVerifyingKey(skB))).toBe(false);
  });
});
