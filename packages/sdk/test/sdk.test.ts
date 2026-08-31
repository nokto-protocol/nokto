import { describe, expect, it, vi } from 'vitest';
import { AssuranceTier, PredicateType } from '@nokto-protocol/schema';
import {
  prepareCompose,
  prepareDisclosure,
  prepareGrant,
  prepareRecordIncome,
  prove,
  submit,
} from '../src/index.js';

const hex = (b: number) => b.toString(16).padStart(2, '0').repeat(32);
const PRINCIPAL = hex(0x11);
const VERIFIER = hex(0x22);
const CHALLENGE = hex(0x33);

const request = () => ({
  type: PredicateType.IncomeAtLeast,
  principalId: PRINCIPAL,
  verifierId: VERIFIER,
  threshold: 500n,
  minTier: AssuranceTier.IssuerAttested,
  periodStart: 0n,
  periodEnd: 9_999_999_999n,
  currency: 'USD',
  challenge: CHALLENGE,
});

describe('prepare', () => {
  it('returns an unproven operation with prover inputs named but not resolved', () => {
    const op = prepareDisclosure(request());
    expect(op.kind).toBe('disclosure');
    expect(op.proof).toBeUndefined();
    expect(op.proverInputs).toBeDefined();
    expect(op.circuit).toBe('discloseIncomeAtLeast');
  });

  it('rejects a malformed identifier rather than passing it through', () => {
    expect(() => prepareDisclosure({ ...request(), principalId: '0xdead' })).toThrow(RangeError);
    expect(() => prepareDisclosure({ ...request(), challenge: 'nonsense' })).toThrow(RangeError);
  });

  it('rejects an inverted period', () => {
    expect(() =>
      prepareDisclosure({ ...request(), periodStart: 100n, periodEnd: 1n }),
    ).toThrow(/period ends before it starts/);
  });

  it('rejects an unknown predicate instead of guessing', () => {
    // Predicates are append-only. An unknown one means a newer SDK is needed.
    expect(() =>
      prepareDisclosure({ ...request(), type: 'income_at_most' as never }),
    ).toThrow(/unsupported predicate/);
  });

  it('never puts recipientId in a recordIncome operation', () => {
    // The circuit derives it from the caller's secret. Accepting it here would
    // reintroduce the replay the binding exists to prevent.
    const op = prepareRecordIncome({
      version: 1,
      recipientId: PRINCIPAL,
      amount: 100n,
      currency: 'USD',
      occurredAt: 1n,
      issuerKeyId: hex(0x44),
      tier: AssuranceTier.IssuerAttested,
      claimNonce: hex(0x55),
    });
    expect(op.publicArgs).not.toContain(PRINCIPAL);
  });

  it('never puts sourceId in a compose operation', () => {
    // The source authorizes, and the circuit derives it from the caller.
    const op = prepareCompose({
      principalId: PRINCIPAL,
      attributionBps: 7000,
      entitlementBps: 5000,
      nonce: hex(0x66),
    });
    expect(op.publicArgs).toContain(PRINCIPAL);
    expect(op.publicArgs).toHaveLength(4);
  });

  it('never puts principalId in a grant operation', () => {
    // This is what stops a service turning a partner's request into a
    // permission: there is no field in which to name someone else.
    const op = prepareGrant({
      verifierId: VERIFIER,
      predicate: request(),
      validUntil: 1n,
      paramsHash: hex(0x77),
    });
    expect(op.publicArgs).not.toContain(PRINCIPAL);
  });

  it('rejects out-of-range basis points', () => {
    for (const bad of [-1, 10001, 1.5]) {
      expect(() =>
        prepareCompose({
          principalId: PRINCIPAL,
          attributionBps: bad,
          entitlementBps: 0,
          nonce: hex(0x66),
        }),
      ).toThrow(RangeError);
    }
  });
});

describe('prove and submit keep witness data off the wire', () => {
  it('prove drops proverInputs', async () => {
    const op = prepareDisclosure(request());
    const proven = await prove(op, async () => new Uint8Array([1, 2, 3]));

    expect(proven.proof).toEqual(new Uint8Array([1, 2, 3]));
    expect('proverInputs' in proven).toBe(false);
  });

  it('the prover is called locally and receives the witness names', async () => {
    const prover = vi.fn(async () => new Uint8Array([9]));
    const op = prepareDisclosure(request());
    await prove(op, prover);

    expect(prover).toHaveBeenCalledOnce();
    expect(prover.mock.calls[0]![0].proverInputs).toBe(op.proverInputs);
  });

  it('REFUSES to submit anything still carrying proverInputs', async () => {
    // The types forbid it, but types vanish at runtime and this is the exact
    // boundary where a mistake puts a user's witness data on the wire.
    const smuggled = {
      kind: 'disclosure' as const,
      circuit: 'discloseIncomeAtLeast',
      publicArgs: [] as const,
      proof: new Uint8Array([1]),
      proverInputs: { secretKey: 'leaked' },
    };
    await expect(submit(smuggled as never, async () => ({ txId: 'x' }))).rejects.toThrow(
      /never be transmitted/,
    );
  });

  it('refuses to submit an unproven operation', async () => {
    // A prepared operation trips the stricter proverInputs guard first, so this
    // checks the proof guard on its own.
    const stripped = {
      kind: 'disclosure' as const,
      circuit: 'discloseIncomeAtLeast',
      publicArgs: [] as const,
      proof: new Uint8Array(),
    };
    await expect(submit(stripped as never, async () => ({ txId: 'x' }))).rejects.toThrow(
      /unproven/,
    );
  });

  it('a prepared operation is refused by the witness guard, not the proof guard', async () => {
    const op = prepareDisclosure(request());
    await expect(submit(op as never, async () => ({ txId: 'x' }))).rejects.toThrow(
      /never be transmitted/,
    );
  });

  it('nothing the submitter sees can reconstruct the holder secrets', async () => {
    let sent: unknown;
    const op = prepareDisclosure(request());
    const proven = await prove(op, async () => new Uint8Array([7]));
    await submit(proven, async (o) => {
      sent = o;
      return { txId: 'tx' };
    });

    const wire = JSON.stringify(sent, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
    for (const secret of ['secretKey', 'proverInputs', 'Nonce', 'Aggregate']) {
      expect(wire).not.toContain(secret);
    }
  });

  it('rejects a prover that returns nothing', async () => {
    const op = prepareDisclosure(request());
    await expect(prove(op, async () => new Uint8Array())).rejects.toThrow(/no proof/);
  });
});
