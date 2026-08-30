import { describe, it, expect } from 'vitest';
import { HolderType, AssuranceTier, PROTOCOL } from '../src/index.js';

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
