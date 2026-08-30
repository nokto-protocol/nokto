import { describe, it, expect } from 'vitest';
import { FIELD_MODULUS } from '@midnight-ntwrk/compact-runtime';
import { pureCircuits } from './managed/encode_probe/contract/index.js';

// The signed-message layout is append-only forever, so how a 32-byte identity
// reaches a Field has to be settled before it is specified.

const bytesOf = (hex: string) => Uint8Array.from(Buffer.from(hex.padStart(64, '0'), 'hex'));

describe('degradeToTransient is NOT safe for identities', () => {
  it('silently discards the least-significant byte', () => {
    const base = pureCircuits.toField(bytesOf('00'));
    const discarded: number[] = [];
    for (let pos = 0; pos < 32; pos++) {
      const b = new Uint8Array(32);
      b[pos] = 0xff;
      if (pureCircuits.toField(b) === base) discarded.push(pos);
    }
    // Byte 31 vanishes. Two account ids differing only there would sign the
    // same message — a 1-in-256 forgery surface, trivially ground out.
    expect(discarded).toEqual([31]);
  });

  it('collapses 256 distinct inputs to one field', () => {
    const s = new Set<string>();
    for (let i = 0; i < 256; i++) {
      s.add(pureCircuits.toField(bytesOf(i.toString(16).padStart(2, '0'))).toString());
    }
    expect(s.size).toBe(1);
  });
});

describe('bytes32ToFields carries all 32 bytes', () => {
  const split = (b: Uint8Array) => pureCircuits.bytes32ToFields(b).map(String).join(':');

  it('every byte position changes the output', () => {
    const base = split(new Uint8Array(32));
    for (let pos = 0; pos < 32; pos++) {
      const b = new Uint8Array(32);
      b[pos] = 0xff;
      expect(split(b), `byte ${pos} was discarded`).not.toBe(base);
    }
  });

  it('is injective over inputs differing only in the low byte', () => {
    const s = new Set<string>();
    for (let i = 0; i < 256; i++) s.add(split(bytesOf(i.toString(16).padStart(2, '0'))));
    expect(s.size).toBe(256);
  });

  it('both halves stay under the field modulus, even all-ones', () => {
    const [hi, lo] = pureCircuits.bytes32ToFields(bytesOf('f'.repeat(64)));
    expect(hi).toBe((1n << 128n) - 1n);
    expect(lo).toBe((1n << 128n) - 1n);
    expect(hi).toBeLessThan(FIELD_MODULUS);
    expect(lo).toBeLessThan(FIELD_MODULUS);
  });

  it('matches an independent TypeScript implementation', () => {
    const ref = (b: Uint8Array) => {
      const be = (from: number) => {
        let v = 0n;
        for (let i = from; i < from + 16; i++) v = (v << 8n) | BigInt(b[i]);
        return v;
      };
      return [be(0), be(16)];
    };
    for (const h of ['00', '01', 'ff', 'deadbeef', 'f'.repeat(64), '9'.repeat(64)]) {
      const b = bytesOf(h);
      expect(pureCircuits.bytes32ToFields(b)).toEqual(ref(b));
    }
  });
});
