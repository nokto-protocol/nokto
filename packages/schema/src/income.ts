import type { AssuranceTier } from './constants.js';

/**
 * The exact tuple an issuer signs. Field order is normative and append-only:
 * never reorder, resize, or reuse a slot. To add a field, append it and
 * increment PROTOCOL.SIGNED_MESSAGE_VERSION.
 *
 * See `encodeSignedMessage` for how this reaches the circuit — it becomes
 * eleven field elements, not a byte string.
 */
export interface SignedIncomeMessage {
  /** PROTOCOL.SIGNED_MESSAGE_VERSION */
  version: number;
  /** hex Bytes<32> — binds the claim to one account. Without it, any observer of a valid signature can replay it into their own account. */
  recipientId: string;
  /** minor units, never a float */
  amount: bigint;
  /** ISO 4217, or a token color for non-fiat. At most 8 ASCII bytes. */
  currency: string;
  /** seconds since epoch */
  occurredAt: bigint;
  /** hex Bytes<32> */
  issuerKeyId: string;
  tier: AssuranceTier;
  /** hex Bytes<32> — replay protection; may be spent only once */
  claimNonce: string;
}

/** A Jubjub Schnorr signature, matching the stdlib's JubjubSchnorrSignature. */
export interface JubjubSignature {
  announcement: { x: bigint; y: bigint };
  response: bigint;
}

export interface IncomeClaim {
  message: SignedIncomeMessage;
  signature: JubjubSignature;
}
