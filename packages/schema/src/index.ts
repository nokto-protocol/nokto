export {
  HolderType,
  AssuranceTier,
  PredicateType,
  PREDICATE,
  PROTOCOL,
  DOMAIN,
  DOMAIN_MAX_BYTES,
} from './constants.js';

export type { AccountAggregate, AccountRecord } from './account.js';
export type { Composition } from './composition.js';
export type { DisclosureGrant, DisclosurePredicate } from './disclosure.js';
export type { IncomeClaim, JubjubSignature, SignedIncomeMessage } from './income.js';
export type { IssuerRecord } from './issuer.js';

export { bytes32ToFields, encodeSignedMessage } from './encode.js';
export { VECTORS } from './vectors.js';

export {
  BindingScheme,
  BINDING_SCHEME_ORDER,
  IMPLEMENTED_BINDING_SCHEMES,
  bindingSchemeAtLeast,
} from './subject.js';
export type { SubjectBinding } from './subject.js';
