import type { SignedIncomeMessage } from './income.js';

const Z = '0'.repeat(64);

const canonical: SignedIncomeMessage = {
  version: 1,
  recipientId: Z.slice(0, 62) + '01',
  amount: 125_00n,
  currency: 'USD',
  occurredAt: 1_756_000_000n,
  issuerKeyId: Z.slice(0, 62) + '02',
  tier: 1,
  claimNonce: Z.slice(0, 62) + '03',
};

/**
 * Deliberately full-entropy. The canonical vector is mostly zeros, so it would
 * not catch a byte-order bug in the high half of a 32-byte value, or two
 * halves being swapped. This one would.
 */
const highEntropy: SignedIncomeMessage = {
  version: 1,
  recipientId: '0123456789abcdeffedcba9876543210' + '00112233445566778899aabbccddeeff',
  amount: (1n << 100n) + 7n,
  currency: 'BRL',
  occurredAt: 1_756_000_000n,
  issuerKeyId: 'ffeeddccbbaa99887766554433221100' + '0f1e2d3c4b5a69788796a5b4c3d2e1f0',
  tier: 3,
  claimNonce: 'deadbeefcafebabe0123456789abcdef' + 'fedcba9876543210f0e1d2c3b4a59687',
};

/**
 * Conformance vectors. A third party proves their implementation agrees with
 * ours by reproducing these exactly; we catch schema/circuit drift the same way.
 *
 * `expected` is a golden value — generated once by running the encoder, not
 * reasoned out. If it ever changes, the wire format has broken, and since the
 * layout is append-only and externally signed, that is a breaking change for
 * every issuer and verifier already deployed.
 */
export const VECTORS = {
  signedMessage: [
    {
      name: 'canonical tier-1 claim',
      input: canonical,
      expected: [
        '1',
        '0',
        '1',
        '12500',
        '6148332683081547776',
        '1756000000',
        '0',
        '2',
        '1',
        '0',
        '3',
      ],
    },
    {
      name: 'high-entropy tier-3 claim',
      input: highEntropy,
      expected: [
        '1',
        '1512366075204170947332355369683137040',
        '88962710306127702866241727433142015',
        '1267650600228229401496703205383',
        '4778965717477228544',
        '1756000000',
        '340193404210632335760508365704335069440',
        '20095106327972375235668719608427373040',
        '3',
        '295990755076957304698161171062762229231',
        '338770000845734292533317652709722396295',
      ],
    },
  ],
} as const;
