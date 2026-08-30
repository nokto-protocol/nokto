import type { AssuranceTier } from './constants.js';

/**
 * A registered issuer's verifying key, bound to the tier it may attest at.
 *
 * The key is a Jubjub point derived OFF-CHAIN — Compact has no in-circuit
 * `jubjubSchnorrVerifyingKey` — and registered here as coordinates.
 *
 * `keyId` is derived from BOTH coordinates. Hashing only X would collide a
 * point with its negation, letting one registration answer for two keys.
 */
export interface IssuerRecord {
  /** hex Bytes<32> */
  keyId: string;
  key: { x: bigint; y: bigint };
  tier: AssuranceTier;
  active: boolean;
}
