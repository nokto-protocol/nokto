import { describe, it, expect } from 'vitest';
import { pureCircuits } from './managed/issuer_probe/contract/index.js';

// degradeToTransient silently truncated. Does `Field as Bytes<32>` too?
describe('issuer key id binds both coordinates', () => {
  it('distinguishes points differing only in Y', () => {
    expect(pureCircuits.keyIdViaBytes(7n, 11n)).not.toEqual(
      pureCircuits.keyIdViaBytes(7n, 12n),
    );
  });

  it('distinguishes points differing only in X', () => {
    expect(pureCircuits.keyIdViaBytes(7n, 11n)).not.toEqual(
      pureCircuits.keyIdViaBytes(8n, 11n),
    );
  });

  it('is injective across 256 low-bit variations of each coordinate', () => {
    const xs = new Set<string>();
    const ys = new Set<string>();
    for (let i = 0; i < 256; i++) {
      xs.add(Buffer.from(pureCircuits.keyIdViaBytes(BigInt(i), 11n)).toString('hex'));
      ys.add(Buffer.from(pureCircuits.keyIdViaBytes(7n, BigInt(i))).toString('hex'));
    }
    expect(xs.size).toBe(256);
    expect(ys.size).toBe(256);
  });
});
