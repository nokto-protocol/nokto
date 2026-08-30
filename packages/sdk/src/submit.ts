import type { ProvenOperation, Submitter } from './types.js';

/**
 * Broadcast a proven operation.
 *
 * Refuses anything still carrying `proverInputs`. The types already forbid it,
 * but types vanish at runtime and this is the boundary where a mistake would
 * put a user's witness data on the wire — so it is checked, not assumed.
 */
export async function submit(
  op: ProvenOperation,
  submitter: Submitter,
): Promise<{ txId: string }> {
  if ('proverInputs' in op && (op as { proverInputs?: unknown }).proverInputs !== undefined) {
    throw new TypeError(
      'refusing to submit an operation carrying proverInputs — witness data must never be transmitted',
    );
  }
  if (!op.proof || op.proof.length === 0) {
    throw new TypeError('refusing to submit an unproven operation');
  }
  return submitter(op);
}
