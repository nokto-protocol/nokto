export type {
  ProvenOperation,
  Prover,
  PublicArgs,
  Submitter,
  UnprovenOperation,
} from './types.js';

export {
  PREDICATE_DOMAIN,
  prepareCompose,
  prepareDisclosure,
  prepareGrant,
  prepareRecordIncome,
} from './prepare.js';
export type { ComposeRequest, DisclosureRequest, GrantRequest } from './prepare.js';

export { prove } from './prove.js';
export { submit } from './submit.js';

// Also re-exported here for convenience. A verifier should prefer
// `@nokto-protocol/sdk/verify`, which pulls in none of the above.
export { verifyDisclosure } from './verify.js';
export type {
  DisclosureClaim,
  DisclosureProof,
  Expectation,
  ProofChecker,
  VerifyFailure,
  VerifyResult,
} from './verify.js';
