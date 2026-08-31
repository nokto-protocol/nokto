import { describe, it, expect } from 'vitest';
import { VECTORS, bytes32ToFields, encodeSignedMessage } from '@nokto-protocol/schema';
import { pureCircuits } from '../managed/message-harness/contract/index.js';

// The circuit and @nokto-protocol/schema must produce byte-identical messages.
// If they diverge, issuers sign one message and the circuit verifies another —
// every claim fails, or the wrong claim succeeds.

const hexToBytes = (h: string) => {
  const s = h.startsWith('0x') ? h.slice(2) : h;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = Number.parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
};

const currencyToU64 = (c: string) => {
  let v = 0n;
  for (let i = 0; i < 8; i++) v = (v << 8n) | BigInt(i < c.length ? c.charCodeAt(i) : 0);
  return v;
};

const viaCircuit = (m: (typeof VECTORS.signedMessage)[number]['input']) =>
  pureCircuits.buildClaimMessage(
    BigInt(m.version),
    hexToBytes(m.recipientId),
    m.amount,
    currencyToU64(m.currency),
    m.occurredAt,
    hexToBytes(m.issuerKeyId),
    BigInt(m.tier),
    hexToBytes(m.claimNonce),
  );

describe('bytes32ToFields matches the schema', () => {
  it.each(['00', '01', 'ff', 'deadbeef', 'f'.repeat(64), '9'.repeat(64)])(
    'agrees on 0x…%s',
    (hex) => {
      const b = hexToBytes(hex.padStart(64, '0'));
      expect(pureCircuits.bytes32ToFields(b)).toEqual(bytes32ToFields(b));
    },
  );

  it('discards no byte, exactly like the schema', () => {
    const base = pureCircuits.bytes32ToFields(new Uint8Array(32)).join(':');
    for (let pos = 0; pos < 32; pos++) {
      const b = new Uint8Array(32);
      b[pos] = 0xff;
      expect(pureCircuits.bytes32ToFields(b).join(':'), `byte ${pos} discarded`).not.toBe(base);
    }
  });
});

describe('buildClaimMessage matches the schema', () => {
  it.each(VECTORS.signedMessage.map((v) => [v.name, v] as const))(
    'agrees on vector: %s',
    (_name, v) => {
      expect(viaCircuit(v.input)).toEqual(encodeSignedMessage(v.input));
    },
  );

  it('reproduces the published golden values', () => {
    // Not just "the two agree" — both must equal what the vectors publish, so
    // a matched pair of drifting implementations still fails.
    for (const v of VECTORS.signedMessage) {
      expect(viaCircuit(v.input).map(String)).toEqual(v.expected);
    }
  });

  it('separates a recipient differing only in its last byte', () => {
    const v = VECTORS.signedMessage[0]!;
    const a = viaCircuit(v.input).join(':');
    const b = viaCircuit({
      ...v.input,
      recipientId: v.input.recipientId.slice(0, -2) + 'ff',
    }).join(':');
    expect(b).not.toBe(a);
  });
});
