import { describe, it, expect } from 'vitest';
import { bytes32ToFields, encodeSignedMessage, PROTOCOL, VECTORS } from '../src/index.js';

const bytesOf = (hex: string) =>
  Uint8Array.from(Buffer.from(hex.padStart(64, '0'), 'hex'));

describe('bytes32ToFields', () => {
  it('carries all 32 bytes — no position is discarded', () => {
    const base = bytes32ToFields(new Uint8Array(32)).join(':');
    for (let pos = 0; pos < 32; pos++) {
      const b = new Uint8Array(32);
      b[pos] = 0xff;
      expect(bytes32ToFields(b).join(':'), `byte ${pos} was discarded`).not.toBe(base);
    }
  });

  it('is injective over inputs differing only in the low byte', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 256; i++) {
      seen.add(bytes32ToFields(bytesOf(i.toString(16).padStart(2, '0'))).join(':'));
    }
    expect(seen.size).toBe(256);
  });

  it('produces exact 128-bit halves at all-ones', () => {
    expect(bytes32ToFields(bytesOf('f'.repeat(64)))).toEqual([
      (1n << 128n) - 1n,
      (1n << 128n) - 1n,
    ]);
  });

  it('rejects anything that is not 32 bytes', () => {
    expect(() => bytes32ToFields(new Uint8Array(31))).toThrow(RangeError);
    expect(() => bytes32ToFields(new Uint8Array(33))).toThrow(RangeError);
  });
});

describe('signed message encoding', () => {
  it.each(VECTORS.signedMessage.map((v) => [v.name, v] as const))(
    'is stable for vector: %s',
    (_name, v) => {
      expect(encodeSignedMessage(v.input).map(String)).toEqual(v.expected);
    },
  );

  it('the high-entropy vector would catch a swapped or byte-reversed half', () => {
    // The canonical vector is mostly zeros and would pass under either bug.
    const v = VECTORS.signedMessage[1]!;
    const slots = encodeSignedMessage(v.input);
    expect(slots[1]).not.toBe(slots[2]);
    expect(slots[6]).not.toBe(slots[7]);
    expect(slots[9]).not.toBe(slots[10]);
    for (const i of [1, 2, 6, 7, 9, 10]) expect(slots[i]).toBeGreaterThan(1n << 96n);
  });

  it('has exactly the pinned number of slots', () => {
    const v = VECTORS.signedMessage[0]!;
    expect(encodeSignedMessage(v.input)).toHaveLength(PROTOCOL.SIGNED_MESSAGE_FIELDS);
  });

  it('changes when any field changes', () => {
    const v = VECTORS.signedMessage[0]!;
    const base = encodeSignedMessage(v.input).join(':');
    for (const altered of [
      { ...v.input, amount: v.input.amount + 1n },
      { ...v.input, tier: 2 as const },
      { ...v.input, occurredAt: v.input.occurredAt + 1n },
      { ...v.input, currency: 'EUR' },
      { ...v.input, version: 2 },
      { ...v.input, issuerKeyId: v.input.issuerKeyId.slice(0, -2) + 'ff' },
      { ...v.input, claimNonce: v.input.claimNonce.slice(0, -2) + 'ff' },
    ]) {
      expect(encodeSignedMessage(altered).join(':')).not.toBe(base);
    }
  });

  it('changes when the recipient differs only in its last byte', () => {
    // The exact forgery degradeToTransient would have allowed: grind an account
    // id matching the victim's first 31 bytes, replay the issuer's signature.
    const v = VECTORS.signedMessage[0]!;
    const a = encodeSignedMessage(v.input).join(':');
    const b = encodeSignedMessage({
      ...v.input,
      recipientId: v.input.recipientId.slice(0, -2) + 'ff',
    }).join(':');
    expect(b).not.toBe(a);
  });

  it('every slot stays under the field modulus', () => {
    // BLS12-381 scalar field, from @midnight-ntwrk/compact-runtime.
    const FIELD_MODULUS =
      0x73eda753299d7d483339d80809a1d80553bda402fffe5bfeffffffff00000001n;
    const v = VECTORS.signedMessage[0]!;
    for (const slot of encodeSignedMessage(v.input)) {
      expect(slot).toBeGreaterThanOrEqual(0n);
      expect(slot).toBeLessThan(FIELD_MODULUS);
    }
    const maxed = encodeSignedMessage({
      ...v.input,
      amount: (1n << 128n) - 1n,
      occurredAt: (1n << 64n) - 1n,
      recipientId: 'f'.repeat(64),
      issuerKeyId: 'f'.repeat(64),
      claimNonce: 'f'.repeat(64),
      currency: 'ABCDEFGH',
    });
    for (const slot of maxed) expect(slot).toBeLessThan(FIELD_MODULUS);
  });

  it('refuses values that do not fit their slot', () => {
    const v = VECTORS.signedMessage[0]!;
    expect(() => encodeSignedMessage({ ...v.input, amount: 1n << 128n })).toThrow(RangeError);
    expect(() => encodeSignedMessage({ ...v.input, occurredAt: 1n << 64n })).toThrow(RangeError);
    expect(() => encodeSignedMessage({ ...v.input, currency: 'TOOLONGXX' })).toThrow(RangeError);
    expect(() => encodeSignedMessage({ ...v.input, recipientId: 'ab' })).toThrow(RangeError);
  });
});
