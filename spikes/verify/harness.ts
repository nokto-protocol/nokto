// Throwaway spike harness. Wraps @midnight-ntwrk/compact-runtime 0.19 so the
// vault/fold/merkle tests can call impure circuits without threading contexts
// by hand. Not shipped — the SDK in Task 11 is the real thing.
import {
  createConstructorContext,
  createCircuitContext,
  dummyContractAddress,
  emptyZswapLocalState,
  type CircuitContext,
} from '@midnight-ntwrk/compact-runtime';

export const CALLER_A = '0'.repeat(64);
export const CALLER_B = '1'.repeat(64);

export class Sim<PS> {
  private ctx!: CircuitContext<PS>;
  readonly address = dummyContractAddress();

  private constructor(
    private readonly contract: any,
    private readonly ledgerOf: (s: any) => any,
    private coinPK: string,
  ) {}

  static async create<PS>(
    contract: any,
    ledgerOf: (s: any) => any,
    privateState: PS,
    coinPK = CALLER_A,
    ...args: unknown[]
  ): Promise<Sim<PS>> {
    const sim = new Sim<PS>(contract, ledgerOf, coinPK);
    const init = await contract.initialState(
      createConstructorContext(privateState, coinPK),
      ...args,
    );
    sim.ctx = createCircuitContext(
      'constructor',
      sim.address,
      coinPK,
      init.currentContractState.data,
      init.currentPrivateState,
    );
    return sim;
  }

  /** Rebuild the context so the next call is attributed to `coinPK`. */
  as(coinPK: string): this {
    this.coinPK = coinPK;
    this.ctx.callContext.currentZswapLocalState = emptyZswapLocalState(coinPK);
    this.ctx.zswapLocalStates[this.address] =
      this.ctx.callContext.currentZswapLocalState;
    return this;
  }

  /** Call an impure circuit and persist the resulting state. */
  async call<T>(name: string, ...args: unknown[]): Promise<T> {
    this.ctx.callContext.circuitId = name;
    const res = await this.contract.impureCircuits[name](this.ctx, ...args);
    this.ctx = res.context;
    return res.result as T;
  }

  ledger() {
    return this.ledgerOf(this.ctx.callContext.currentQueryContext.state);
  }

  zswap() {
    return this.ctx.zswapLocalStates[this.address];
  }

  privateState(): PS {
    return this.ctx.callContext.currentPrivateState as PS;
  }
}
