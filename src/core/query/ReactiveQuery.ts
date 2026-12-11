import {
  CancelledError,
  QueryObserver,
  type FetchStatus,
  type QueryClient,
  type QueryFunction,
  type QueryKey,
  type QueryObserverResult,
  type QueryStatus,
} from '@tanstack/query-core';
import { action, computed, makeObservable, observableRef } from 'mobx';

export type ReactiveQueryOptions<TData> = {
  readonly queryKey: QueryKey;
  readonly queryFn: QueryFunction<TData>;
  readonly isExpectedError?: (error: unknown) => boolean;
};

export class ReactiveQuery<TData> {
  private result: QueryObserverResult<TData, unknown> | undefined;
  private unsubscribeObserver: (() => void) | undefined;

  constructor(
    private readonly client: QueryClient,
    private readonly options: ReactiveQueryOptions<TData>,
  ) {
    makeObservable<this, 'result'>(this, {
      result: observableRef,
      data: computed,
      error: computed,
      status: computed,
      fetchStatus: computed,
      cancel: action,
    });
  }

  get data(): TData | undefined {
    return this.result?.data;
  }

  get error(): unknown {
    return this.result?.error;
  }

  get status(): QueryStatus {
    return this.result?.status ?? 'pending';
  }

  get fetchStatus(): FetchStatus {
    return this.result?.fetchStatus ?? 'idle';
  }

  subscribe(onUpdate?: (update: { readonly hasNewData: boolean }) => void): void {
    if (this.unsubscribeObserver) return;

    const { queryKey } = this.options;
    // A disabled observer still replaces the query options. The retryer reads queryFn
    // only when it runs, after the fetch notification or after an offline pause.
    const pendingQueryFn = this.client.getQueryCache().find<TData, unknown>({
      queryKey,
      exact: true,
      predicate: (query) => query.state.fetchStatus !== 'idle',
    })?.options.queryFn;

    const observer = new QueryObserver<TData, unknown>(this.client, {
      queryKey,
      enabled: false,
      ...(pendingQueryFn === undefined ? {} : { queryFn: pendingQueryFn }),
    });

    const update = action((result: QueryObserverResult<TData, unknown>) => {
      const previous = this.result;
      this.result = result;
      onUpdate?.({
        hasNewData:
          result.isSuccess &&
          (result.data !== previous?.data || result.dataUpdatedAt !== previous?.dataUpdatedAt),
      });
    });

    this.unsubscribeObserver = observer.subscribe(update);
    update(observer.getCurrentResult());
  }

  unsubscribe(): void {
    const unsubscribe = this.unsubscribeObserver;
    this.unsubscribeObserver = undefined;
    unsubscribe?.();
  }

  /** Resolves on cancellation and expected failures. Unexpected failures reject. */
  async fetch(): Promise<TData | undefined> {
    const { queryKey, queryFn, isExpectedError } = this.options;

    try {
      return await this.client.query({ queryKey, queryFn });
    } catch (error) {
      if (error instanceof CancelledError || isExpectedError?.(error)) return undefined;

      throw error;
    }
  }

  async cancel(beforeCancel?: () => void): Promise<void> {
    const { queryKey } = this.options;
    const status = this.client.getQueryState(queryKey)?.fetchStatus;
    if (status === undefined || status === 'idle') return;

    beforeCancel?.();
    await this.client.cancelQueries({ queryKey, exact: true });
  }
}
