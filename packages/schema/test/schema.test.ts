import { describe, it, expect } from 'vitest';
import { HolderType, AssuranceTier, DOMAIN, DOMAIN_MAX_BYTES, PROTOCOL } from '../src/index.js';

describe('schema constants', () => {
  it('exposes the three holder types', () => {
    expect(HolderType.Person).toBe('person');
    expect(HolderType.Company).toBe('company');
    expect(HolderType.Agent).toBe('agent');
  });

  it('orders assurance tiers so lower is stronger', () => {
    expect(AssuranceTier.IssuerAttested).toBe(1);
    expect(AssuranceTier.RailObserved).toBe(2);
    expect(AssuranceTier.SelfDeclared).toBe(3);
    expect(AssuranceTier.IssuerAttested).toBeLessThan(AssuranceTier.SelfDeclared);
  });

  it('pins protocol parameters that must match the circuits', () => {
    expect(PROTOCOL.MAX_DEPTH).toBeGreaterThanOrEqual(3);
    // 16 is the measured value from Task 1, not a floor to be tuned. Asserted
    // exactly, because the generated contract is built against this number.
    expect(PROTOCOL.MAX_FANIN).toBe(16);
    expect(PROTOCOL.SIGNED_MESSAGE_VERSION).toBe(1);
    expect(PROTOCOL.SIGNED_MESSAGE_FIELDS).toBe(11);
  });
});

describe('domain separators', () => {
  it('all fit the 32 bytes pad() allows in-circuit', () => {
    // pad(32, s) is a COMPILE error when s is longer, so an over-long separator
    // is only discovered when someone tries to build the contract.
    for (const [name, value] of Object.entries(DOMAIN)) {
      expect(new TextEncoder().encode(value).length, `DOMAIN.${name}`)
        .toBeLessThanOrEqual(DOMAIN_MAX_BYTES);
    }
  });

  it('are all distinct — a shared separator makes two hashes linkable', () => {
    const values = Object.values(DOMAIN);
    expect(new Set(values).size).toBe(values.length);
  });
});
