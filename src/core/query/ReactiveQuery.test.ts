import { onlineManager, type QueryFunctionContext, type QueryKey } from '@tanstack/query-core';
import { autorun } from 'mobx';
import { expect, test, vi } from 'vitest';
import { createQueryClient, ReactiveQuery } from './index';

const QUERY_KEY = ['collection'] as const;
const STALE_BY = 6 * 60_000;

type PendingRequest = {
  signal: AbortSignal;
  respond(data: string): void;
  fail(error: Error): void;
};

function createHarness(onTestFinished: (cleanup: () => void) => void) {
  const client = createQueryClient();
  const adapters: ReactiveQuery<string>[] = [];
  const requests: PendingRequest[] = [];
  let onRequest: ((request: PendingRequest) => void) | undefined;

  const queryFn = vi.fn(
    ({ signal }: QueryFunctionContext) =>
      new Promise<string>((respond, fail) => {
        const request = { signal, respond, fail };
        requests.push(request);
        onRequest?.(request);
        onRequest = undefined;
      }),
  );

  onTestFinished(() => {
    adapters.forEach((adapter) => adapter.unsubscribe());
    client.clear();
  });

  return {
    client,
    queryFn,
    createQuery(queryKey: QueryKey = QUERY_KEY) {
      const adapter = new ReactiveQuery(client, { queryKey, queryFn });
      adapters.push(adapter);
      return adapter;
    },
    requestAt(index: number) {
      const request = requests[index];
      if (!request) throw new Error(`Request ${index} has not started`);
      return request;
    },
    nextRequest() {
      return new Promise<PendingRequest>((resolve) => {
        onRequest = resolve;
      });
    },
  };
}

test('construction leaves the cache, network, subscriptions and timers untouched', ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const harness = createHarness(onTestFinished);
  const timerCount = vi.getTimerCount();
  const observer = vi.fn();
  onTestFinished(harness.client.getQueryCache().subscribe(observer));

  const query = harness.createQuery();
  expect(query.data).toBeUndefined();
  expect(query.status).toBe('pending');
  expect(query.fetchStatus).toBe('idle');
  expect(harness.client.getQueryState(QUERY_KEY)).toBeUndefined();
  expect(harness.queryFn).not.toHaveBeenCalled();
  expect(observer).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(timerCount);
});

test('observes cache updates only while subscribed and reads the latest cache on reconnect', ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const query = harness.createQuery();
  const observe = vi.fn();
  const update = vi.fn();
  onTestFinished(autorun(() => observe(query.data, query.status, query.fetchStatus)));
  query.subscribe(update);
  query.subscribe(update);
  expect(update.mock.calls).toEqual([[{ hasNewData: false }]]);

  harness.client.setQueryData(QUERY_KEY, 'first');
  expect(update).toHaveBeenLastCalledWith({ hasNewData: true });
  query.unsubscribe();
  query.unsubscribe();
  expect(harness.client.getQueryData(QUERY_KEY)).toBe('first');
  harness.client.removeQueries({ queryKey: QUERY_KEY, exact: true });
  harness.client.setQueryData(QUERY_KEY, 'second');
  expect(query.data).toBe('first');

  query.subscribe(update);
  expect(observe.mock.calls).toEqual([
    [undefined, 'pending', 'idle'],
    ['first', 'success', 'idle'],
    ['second', 'success', 'idle'],
  ]);
  expect(update.mock.calls).toEqual([
    [{ hasNewData: false }],
    [{ hasNewData: true }],
    [{ hasNewData: true }],
  ]);
  expect(harness.queryFn).not.toHaveBeenCalled();
});

test('uses fresh cache and shares a single stale refresh while another observer stays subscribed', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const first = harness.createQuery();
  const second = harness.createQuery();
  first.subscribe();
  second.subscribe();
  harness.client.setQueryData(QUERY_KEY, 'cached');
  await expect(first.fetch()).resolves.toBe('cached');
  expect(harness.queryFn).not.toHaveBeenCalled();

  harness.client.setQueryData(QUERY_KEY, 'cached', { updatedAt: Date.now() - STALE_BY });
  const fetch = first.fetch();
  const joined = second.fetch();
  const request = harness.requestAt(0);
  expect(second.fetchStatus).toBe('fetching');
  expect(second.data).toBe('cached');
  expect(harness.queryFn).toHaveBeenCalledTimes(1);

  first.unsubscribe();
  expect(request.signal.aborted).toBe(false);
  request.respond('refreshed');
  await expect(Promise.all([fetch, joined])).resolves.toEqual(['refreshed', 'refreshed']);
  expect(second.status).toBe('success');
  first.subscribe();
  expect(first.data).toBe('refreshed');
});

test('only cancels the exact active key and distinguishes idle from in-flight cancellation', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const query = harness.createQuery();
  const child = harness.createQuery([...QUERY_KEY, 'child']);
  const beforeCancel = vi.fn();
  await query.cancel(beforeCancel);
  expect(beforeCancel).not.toHaveBeenCalled();

  query.subscribe();
  child.subscribe();
  const fetch = query.fetch();
  const childFetch = child.fetch();
  await query.cancel(beforeCancel);

  expect(beforeCancel).toHaveBeenCalledTimes(1);
  expect(harness.requestAt(0).signal.aborted).toBe(true);
  expect(harness.requestAt(1).signal.aborted).toBe(false);
  expect(query.fetchStatus).toBe('idle');
  expect(query.status).toBe('pending');
  await expect(fetch).resolves.toBeUndefined();
  harness.requestAt(0).respond('discarded');
  harness.requestAt(1).respond('unaffected');
  await expect(childFetch).resolves.toBe('unaffected');
});

test('keeps the original error in the snapshot and only resolves configured failures', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const expected = new Error('Expected request failure');
  const unexpected = new TypeError('Unexpected programming failure');
  const query = new ReactiveQuery(harness.client, {
    queryKey: QUERY_KEY,
    queryFn: harness.queryFn,
    isExpectedError: (error) => error === expected,
  });
  query.subscribe();
  onTestFinished(() => query.unsubscribe());

  const first = query.fetch();
  harness.requestAt(0).fail(expected);
  await expect(first).resolves.toBeUndefined();
  expect(query.status).toBe('error');
  expect(query.error).toBe(expected);

  const second = query.fetch();
  harness.requestAt(1).fail(unexpected);
  await expect(second).rejects.toBe(unexpected);
  expect(query.error).toBe(unexpected);
});

test('preserves the query function when an observer joins during the fetch notification', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const first = harness.createQuery();
  const otherQueryFn = vi.fn(async () => 'other');
  const second = new ReactiveQuery(harness.client, { queryKey: QUERY_KEY, queryFn: otherQueryFn });
  first.subscribe();
  onTestFinished(() => second.unsubscribe());
  onTestFinished(
    harness.client.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'fetch') second.subscribe();
    }),
  );

  const started = harness.nextRequest();
  const fetch = first.fetch();
  const request = await Promise.race([started, fetch.then(() => null)]);
  if (!request) throw new Error('The fetch settled before its query function ran');
  expect(second.fetchStatus).toBe('fetching');
  request.respond('first');
  await expect(fetch).resolves.toBe('first');
  expect(second.data).toBe('first');
  expect(otherQueryFn).not.toHaveBeenCalled();
});

test('preserves the query function when an observer joins a paused request', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const wasOnline = onlineManager.isOnline();
  onlineManager.setOnline(false);
  harness.client.mount();
  onTestFinished(() => {
    harness.client.unmount();
    onlineManager.setOnline(wasOnline);
  });

  const first = harness.createQuery();
  const second = harness.createQuery();
  first.subscribe();
  const fetch = first.fetch();
  second.subscribe();
  expect(harness.queryFn).not.toHaveBeenCalled();
  expect(first.fetchStatus).toBe('paused');
  expect(second.fetchStatus).toBe('paused');

  const started = harness.nextRequest();
  onlineManager.setOnline(true);
  const request = await Promise.race([started, fetch.then(() => null)]);
  if (!request) throw new Error('The resumed fetch settled before its query function ran');
  expect(second.fetchStatus).toBe('fetching');
  request.respond('resumed');
  await expect(fetch).resolves.toBe('resumed');
  expect(second.data).toBe('resumed');
  expect(harness.queryFn).toHaveBeenCalledTimes(1);
});
