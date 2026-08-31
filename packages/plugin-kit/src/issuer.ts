import {
  PROTOCOL,
  type AssuranceTier,
  type IncomeClaim,
  type JubjubSignature,
  type SignedIncomeMessage,
} from '@nokto-protocol/schema';

/**
 * Turn a rail's own payout record into a Nokto income claim.
 *
 * An adapter builds and validates. It does NOT sign: the signing key belongs to
 * the issuer's infrastructure, and a kit that took the key would be asking every
 * integrator to hand it over. `sign` takes an injected signer instead.
 */
export interface IssuerAdapterConfig<P> {
  name: string;
  /**
   * The tier this issuer is REGISTERED at. It is not a claim the adapter makes:
   * the contract compares this against the registry and rejects a mismatch, so
   * setting it higher here changes nothing except that claims stop being
   * accepted.
   */
  tier: AssuranceTier;
  /** Project a rail-specific payout onto the protocol's fields. */
  toClaim: (payout: P) => {
    recipientId: string;
    amount: bigint;
    currency: string;
    occurredAt: bigint;
  };
}

export interface BuildOptions {
  /**
   * Unique per claim. Required rather than generated, because a duplicate makes
   * the claim unusable — the contract spends the nonce once — and because a kit
   * silently generating randomness would make claims irreproducible for the
   * issuer's own reconciliation.
   */
  claimNonce: string;
  issuerKeyId: string;
}

export interface IssuerAdapter<P> {
  readonly name: string;
  readonly tier: AssuranceTier;
  build(payout: P, options: BuildOptions): SignedIncomeMessage;
  sign(
    message: SignedIncomeMessage,
    signer: (m: SignedIncomeMessage) => JubjubSignature | Promise<JubjubSignature>,
  ): Promise<IncomeClaim>;
}

const hex32 = (h: string, what: string): string => {
  const s = h.startsWith('0x') ? h.slice(2) : h;
  if (!/^[0-9a-fA-F]{64}$/.test(s)) throw new RangeError(`${what} must be 32-byte hex`);
  return s.toLowerCase();
};

export function defineIssuerAdapter<P>(config: IssuerAdapterConfig<P>): IssuerAdapter<P> {
  return {
    name: config.name,
    tier: config.tier,

    build(payout, options) {
      const c = config.toClaim(payout);

      if (c.amount < 0n) throw new RangeError('amount must not be negative');
      if (c.amount >= 1n << 128n) throw new RangeError('amount does not fit in 128 bits');
      if (c.occurredAt < 0n || c.occurredAt >= 1n << 64n) {
        throw new RangeError('occurredAt does not fit in 64 bits');
      }
      if (c.currency.length === 0 || c.currency.length > 8) {
        throw new RangeError('currency must be 1..8 bytes');
      }
      if (!/^[\x20-\x7e]+$/.test(c.currency)) {
        throw new RangeError('currency must be ASCII');
      }

      return {
        version: PROTOCOL.SIGNED_MESSAGE_VERSION,
        recipientId: hex32(c.recipientId, 'recipientId'),
        amount: c.amount,
        currency: c.currency,
        occurredAt: c.occurredAt,
        issuerKeyId: hex32(options.issuerKeyId, 'issuerKeyId'),
        tier: config.tier,
        claimNonce: hex32(options.claimNonce, 'claimNonce'),
      };
    },

    async sign(message, signer) {
      return { message, signature: await signer(message) };
    },
  };
}
