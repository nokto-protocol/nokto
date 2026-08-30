import { describe, it, expect } from 'vitest';
import {
  CompactTypeField,
  CompactTypeVector,
  jubjubSchnorrSign,
  jubjubSchnorrVerifyingKey,
  sampleJubjubSchnorrSk,
} from '@midnight-ntwrk/compact-runtime';
import { pureCircuits } from './managed/claim_msg/contract/index.js';
import { encodeSignedMessage } from '../../packages/schema/src/encode.js';
import { VECTORS } from '../../packages/schema/src/vectors.js';

// The claim Task 3 makes is only true end to end: a message this encoder
// produces must be signable off-chain and verifiable in-circuit. Neither the
// TypeScript tests nor the Compact tests prove that on their own.

const MSG_TYPE = new CompactTypeVector(11, CompactTypeField);

describe('schema encoding round-trips through the circuit', () => {
  it.each(VECTORS.signedMessage.map((v) => [v.name, v] as const))(
    'signs and verifies vector: %s',
    (_name, v) => {
      const sk = sampleJubjubSchnorrSk();
      const vk = jubjubSchnorrVerifyingKey(sk);
      const msg = encodeSignedMessage(v.input);

      expect(msg).toHaveLength(11);
      const sig = jubjubSchnorrSign(MSG_TYPE, msg, sk);

      expect(pureCircuits.verifyClaim(msg, sig, vk)).toBe(true);
    },
  );

  it('rejects a claim replayed into a different account', () => {
    // The forgery degradeToTransient would have permitted: same issuer, same
    // signature, recipient id differing only in its last byte.
    const sk = sampleJubjubSchnorrSk();
    const vk = jubjubSchnorrVerifyingKey(sk);
    const v = VECTORS.signedMessage[0]!;

    const genuine = encodeSignedMessage(v.input);
    const sig = jubjubSchnorrSign(MSG_TYPE, genuine, sk);

    const attacker = encodeSignedMessage({
      ...v.input,
      recipientId: v.input.recipientId.slice(0, -2) + 'ff',
    });

    expect(pureCircuits.verifyClaim(genuine, sig, vk)).toBe(true);
    expect(pureCircuits.verifyClaim(attacker, sig, vk)).toBe(false);
  });

  it('rejects a tampered amount', () => {
    const sk = sampleJubjubSchnorrSk();
    const vk = jubjubSchnorrVerifyingKey(sk);
    const v = VECTORS.signedMessage[0]!;
    const sig = jubjubSchnorrSign(MSG_TYPE, encodeSignedMessage(v.input), sk);

    const inflated = encodeSignedMessage({ ...v.input, amount: v.input.amount * 100n });
    expect(pureCircuits.verifyClaim(inflated, sig, vk)).toBe(false);
  });

  it('rejects a claim signed by an unregistered issuer', () => {
    const real = sampleJubjubSchnorrSk();
    const rogue = sampleJubjubSchnorrSk();
    const v = VECTORS.signedMessage[0]!;
    const msg = encodeSignedMessage(v.input);

    const sig = jubjubSchnorrSign(MSG_TYPE, msg, rogue);
    expect(pureCircuits.verifyClaim(msg, sig, jubjubSchnorrVerifyingKey(real))).toBe(false);
  });
});
