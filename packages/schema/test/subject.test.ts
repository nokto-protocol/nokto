import { describe, it, expect } from 'vitest';
import {
  BINDING_SCHEME_ORDER,
  BindingScheme,
  IMPLEMENTED_BINDING_SCHEMES,
  bindingSchemeAtLeast,
} from '../src/index.js';

describe('binding schemes', () => {
  it('allocates an id for Midnight Passport without implementing it', () => {
    // Passport is still in development. Reserving the id now means shipping it
    // later is an addition, not a renumbering that breaks pinned verifiers.
    expect(BindingScheme.MidnightPassport).toBe(2);
    expect(IMPLEMENTED_BINDING_SCHEMES).toContain(BindingScheme.SelfAsserted);
    expect(IMPLEMENTED_BINDING_SCHEMES).not.toContain(BindingScheme.MidnightPassport);
  });

  it('orders schemes weakest first', () => {
    expect(BINDING_SCHEME_ORDER[0]).toBe(BindingScheme.SelfAsserted);
    expect(BINDING_SCHEME_ORDER.at(-1)).toBe(BindingScheme.MidnightPassport);
  });

  it('lets a verifier refuse self-asserted bindings', () => {
    expect(bindingSchemeAtLeast(BindingScheme.SelfAsserted, BindingScheme.SelfAsserted)).toBe(true);
    expect(bindingSchemeAtLeast(BindingScheme.MidnightPassport, BindingScheme.SelfAsserted)).toBe(true);
    expect(bindingSchemeAtLeast(BindingScheme.SelfAsserted, BindingScheme.MidnightPassport)).toBe(false);
  });

  it('covers every declared scheme in the order', () => {
    expect([...BINDING_SCHEME_ORDER].sort()).toEqual(Object.values(BindingScheme).sort());
  });
});
