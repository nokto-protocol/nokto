/**
 * Test simulator for Compact contracts.
 *
 * Wraps @midnight-ntwrk/compact-runtime 0.22 so tests can call impure circuits
 * without threading CircuitContexts by hand. Circuits are async in this runtime
 * version, and `createCircuitContext` takes one `CircuitContextOptions` object
 * (see the runtime's dist/circuit-context.d.ts) — both are easy to get wrong
 * from memory.
 */
import {
  createCircuitContext,
  createConstructorContext,
  dummyContractAddress,
  emptyZswapLocalState,
  type CircuitContext,
} from '@midnight-ntwrk/compact-runtime';

/** Two distinct coin public keys, for tests that need more than one caller. */
export const CALLER_A = '0'.repeat(64);
export const CALLER_B = '1'.repeat(64);

export class Sim<PS> {
  private ctx!: CircuitContext<PS>;
  readonly address = dummyContractAddress();

  private constructor(
    private readonly contract: any,
    private readonly ledgerOf: (s: any) => any,
  ) {}

  static async deploy<PS>(
    contract: any,
    ledgerOf: (s: any) => any,
    privateState: PS,
    options: { coinPK?: string; args?: unknown[] } = {},
  ): Promise<Sim<PS>> {
    const coinPK = options.coinPK ?? CALLER_A;
    const sim = new Sim<PS>(contract, ledgerOf);
    const init = await contract.initialState(
      createConstructorContext(privateState, coinPK),
      ...(options.args ?? []),
    );
    sim.ctx = createCircuitContext({
      circuitId: 'constructor',
      contractAddress: sim.address,
      coinPublicKeyOrZswapState: coinPK,
      contractState: init.currentContractState.data,
      privateState: init.currentPrivateState,
    });
    return sim;
  }

  /** Call an impure circuit and persist the resulting state. */
  async call<T>(name: string, ...args: unknown[]): Promise<T> {
    this.ctx.callContext.circuitId = name;
    const res = await this.contract.impureCircuits[name](this.ctx, ...args);
    this.ctx = res.context;
    return res.result as T;
  }

  /**
   * Call a circuit WITHOUT persisting state, so a rejection leaves the
   * simulator untouched and the test can assert nothing changed.
   */
  async attempt<T>(name: string, ...args: unknown[]): Promise<T> {
    const snapshot = this.ctx;
    try {
      this.ctx.callContext.circuitId = name;
      const res = await this.contract.impureCircuits[name](this.ctx, ...args);
      return res.result as T;
    } finally {
      this.ctx = snapshot;
    }
  }

  /** Swap the private state, so the next call comes from a different holder. */
  as(privateState: PS, coinPK?: string): this {
    this.ctx.callContext.currentPrivateState = privateState;
    if (coinPK !== undefined) {
      this.ctx.callContext.currentZswapLocalState = emptyZswapLocalState(coinPK);
      this.ctx.zswapLocalStates[this.address] = this.ctx.callContext.currentZswapLocalState;
    }
    return this;
  }

  /** Merge fields into the private state, leaving the rest (e.g. `sk`) alone. */
  patch(partial: Partial<PS>): this {
    this.ctx.callContext.currentPrivateState = {
      ...(this.ctx.callContext.currentPrivateState as object),
      ...partial,
    } as PS;
    return this;
  }

  ledger() {
    return this.ledgerOf(this.ctx.callContext.currentQueryContext.state);
  }

  privateState(): PS {
    return this.ctx.callContext.currentPrivateState as PS;
  }
}
