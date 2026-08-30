import type { SignedIncomeMessage } from './income.js';

// No Buffer anywhere in this package: it is consumed in browsers too, where
// the SDK generates proofs client-side. Everything here is platform-neutral.
const hex32 = (h: string): Uint8Array => {
  const s = h.startsWith('0x') ? h.slice(2) : h;
  if (s.length !== 64 || !/^[0-9a-fA-F]{64}$/.test(s)) {
    throw new RangeError('expected 32-byte hex');
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = Number.parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
};

/** ASCII only — a currency code or token color, never arbitrary text. */
const asciiPadded = (s: string, width: number, what: string): Uint8Array => {
  const out = new Uint8Array(width);
  if (s.length > width) throw new RangeError(`${what} must be at most ${width} bytes`);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c > 0x7f) throw new RangeError(`${what} must be ASCII`);
    out[i] = c;
  }
  return out;
};

const beUint = (b: Uint8Array, from: number, len: number): bigint => {
  let v = 0n;
  for (let i = from; i < from + len; i++) v = (v << 8n) | BigInt(b[i]!);
  return v;
};

const fits = (v: bigint, bits: number, what: string): bigint => {
  if (v < 0n || v >= 1n << BigInt(bits)) {
    throw new RangeError(`${what} does not fit in ${bits} bits`);
  }
  return v;
};

/**
 * Carry a 32-byte value into two field elements without loss.
 *
 * Deliberately NOT Compact's `degradeToTransient`. That silently discards the
 * least-significant byte, so two identities differing only in their last byte
 * would produce the same signed message — an attacker grinds an account id
 * matching a victim's first 31 bytes in 256 tries, then replays the issuer's
 * signature into their own account, with every signature still verifying.
 *
 * Each half here is exactly 128 bits, well under the ~255-bit field modulus,
 * so neither is reduced. `contracts/lib/message.compact` mirrors this exactly.
 */
export function bytes32ToFields(b: Uint8Array): [bigint, bigint] {
  if (b.length !== 32) throw new RangeError('expected 32 bytes');
  return [beUint(b, 0, 16), beUint(b, 16, 16)];
}

/**
 * The normative signed message: eleven field elements, in fixed slots.
 *
 * `jubjubSchnorrVerify<size>` takes `Vector<size, Field>`, so a byte string
 * cannot be handed to it. Slot order is append-only — never reorder, resize, or
 * reuse a slot. To add a field, append it and increment
 * `PROTOCOL.SIGNED_MESSAGE_VERSION`.
 *
 *   0     version              16 bits
 *   1-2   recipientId hi, lo   128 + 128
 *   3     amount               128 bits
 *   4     currency             64 bits (8 ASCII bytes, big-endian, zero-padded)
 *   5     occurredAt           64 bits
 *   6-7   issuerKeyId hi, lo   128 + 128
 *   8     tier                 8 bits
 *   9-10  claimNonce hi, lo    128 + 128
 */
export function encodeSignedMessage(m: SignedIncomeMessage): bigint[] {
  const currencyPadded = asciiPadded(m.currency, 8, 'currency');

  const [recipientHi, recipientLo] = bytes32ToFields(hex32(m.recipientId));
  const [issuerHi, issuerLo] = bytes32ToFields(hex32(m.issuerKeyId));
  const [nonceHi, nonceLo] = bytes32ToFields(hex32(m.claimNonce));

  return [
    fits(BigInt(m.version), 16, 'version'),
    recipientHi,
    recipientLo,
    fits(m.amount, 128, 'amount'),
    beUint(currencyPadded, 0, 8),
    fits(m.occurredAt, 64, 'occurredAt'),
    issuerHi,
    issuerLo,
    fits(BigInt(m.tier), 8, 'tier'),
    nonceHi,
    nonceLo,
  ];
}
