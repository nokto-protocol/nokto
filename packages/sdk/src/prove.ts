import type { ProvenOperation, Prover, UnprovenOperation } from './types.js';

/**
 * Generate the proof locally.
 *
 * The `Prover` is injected rather than constructed here, so this package never
 * reaches for a network endpoint of its own. Proof generation on Midnight is
 * client-side regardless; keeping the dependency out of the SDK means an
 * integrator can see, from their own code, that nothing leaves the machine.
 *
 * The returned operation carries no `proverInputs` — witness data is dropped
 * here, once, rather than being trusted not to travel further.
 */
export async function prove(
  op: UnprovenOperation,
  prover: Prover,
): Promise<ProvenOperation> {
  const proof = await prover(op);
  if (!(proof instanceof Uint8Array) || proof.length === 0) {
    throw new TypeError('prover returned no proof');
  }
  return {
    kind: op.kind,
    circuit: op.circuit,
    publicArgs: op.publicArgs,
    proof,
  };
}
