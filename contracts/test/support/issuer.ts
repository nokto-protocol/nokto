/**
 * Off-chain issuer signing, exactly as a real issuer would do it.
 *
 * The verifying key is derived here because Compact has no in-circuit
 * jubjubSchnorrVerifyingKey — the key is established off-chain and registered
 * on-chain as a point.
 */
import {
  CompactTypeField,
  CompactTypeVector,
  jubjubSchnorrSign,
  jubjubSchnorrVerifyingKey,
} from '@midnight-ntwrk/compact-runtime';
import { encodeSignedMessage, type SignedIncomeMessage } from '@nokto-protocol/schema';

const MSG_TYPE = new CompactTypeVector(11, CompactTypeField);

export interface Issuer {
  sk: bigint;
  keyX: bigint;
  keyY: bigint;
}

export function issuer(sk: bigint): Issuer {
  const vk = jubjubSchnorrVerifyingKey(sk);
  return { sk, keyX: vk.x, keyY: vk.y };
}

/** Sign a claim. The message is the schema's, so the circuit and issuer agree. */
export function signClaim(iss: Issuer, m: SignedIncomeMessage) {
  return jubjubSchnorrSign(MSG_TYPE, encodeSignedMessage(m), iss.sk);
}

export const hexToBytes = (h: string): Uint8Array => {
  const s = h.startsWith('0x') ? h.slice(2) : h;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = Number.parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
};

export const bytesToHex = (b: Uint8Array): string =>
  Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

export const currencyToU64 = (c: string): bigint => {
  let v = 0n;
  for (let i = 0; i < 8; i++) v = (v << 8n) | BigInt(i < c.length ? c.charCodeAt(i) : 0);
  return v;
};
