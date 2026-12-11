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
  private queryResult: QueryObserverResult<TData, unknown> | undefined;
  private unsubscribeObserver: (() => void) | undefined;

  constructor(
    private readonly queryClient: QueryClient,
    private readonly options: ReactiveQueryOptions<TData>,
  ) {
    makeObservable<this, 'queryResult'>(this, {
      queryResult: observableRef,
      data: computed,
      error: computed,
      status: computed,
      fetchStatus: computed,
      cancel: action,
    });
  }

  get data(): TData | undefined {
    return this.queryResult?.data;
  }

  get error(): unknown {
    return this.queryResult?.error;
  }

  get status(): QueryStatus {
    return this.queryResult?.status ?? 'pending';
  }

  get fetchStatus(): FetchStatus {
    return this.queryResult?.fetchStatus ?? 'idle';
  }

  subscribe(onUpdate?: (update: { readonly hasNewData: boolean }) => void): void {
    if (this.unsubscribeObserver) return;

    const { queryKey } = this.options;
    // A disabled observer still replaces the query options. The retryer reads queryFn
    // only when it runs, after the fetch notification or after an offline pause.
    const pendingQueryFn = this.queryClient.getQueryCache().find<TData, unknown>({
      queryKey,
      exact: true,
      predicate: (query) => query.state.fetchStatus !== 'idle',
    })?.options.queryFn;

    const observer = new QueryObserver<TData, unknown>(this.queryClient, {
      queryKey,
      enabled: false,
      ...(pendingQueryFn === undefined ? {} : { queryFn: pendingQueryFn }),
    });

    const update = action((queryResult: QueryObserverResult<TData, unknown>) => {
      const previous = this.queryResult;
      this.queryResult = queryResult;
      onUpdate?.({
        hasNewData:
          queryResult.isSuccess &&
          (queryResult.data !== previous?.data ||
            queryResult.dataUpdatedAt !== previous?.dataUpdatedAt),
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
      return await this.queryClient.query({ queryKey, queryFn });
    } catch (error) {
      if (error instanceof CancelledError || isExpectedError?.(error)) return undefined;

      throw error;
    }
  }

  async cancel(beforeCancel?: () => void): Promise<void> {
    const { queryKey } = this.options;
    const status = this.queryClient.getQueryState(queryKey)?.fetchStatus;
    if (status === undefined || status === 'idle') return;

    beforeCancel?.();
    await this.queryClient.cancelQueries({ queryKey, exact: true });
  }
}
