import { onlineManager } from '@tanstack/query-core';
import { expect, test, vi } from 'vitest';
import { cardCollectionQueryKey } from '@/entities/card';
import { collection, createCardExplorerHarness } from '@/test/createCardExplorerHarness';

test('activates the graph on mount and reuses the fresh cache on remount', async ({
  onTestFinished,
}) => {
  const harness = createCardExplorerHarness();
  onTestFinished(harness.dispose);
  expect(harness.requests).toHaveLength(0);
  expect(harness.queryClient.getQueryState(cardCollectionQueryKey)).toBeUndefined();

  harness.mount();
  expect(harness.requests).toHaveLength(1);
  const cachedQuery = harness.queryClient
    .getQueryCache()
    .find({ queryKey: cardCollectionQueryKey });
  expect(cachedQuery?.getObserversCount()).toBe(1);
  harness.requestAt(0).respond(collection);
  await vi.waitFor(() => expect(harness.model.controller.cards).toEqual(collection));

  harness.unmount();
  expect(cachedQuery?.getObserversCount()).toBe(0);
  expect(harness.queryClient.getQueryData(cardCollectionQueryKey)).toEqual(collection);
  harness.mount();
  expect(cachedQuery?.getObserversCount()).toBe(1);
  expect(harness.requests).toHaveLength(1);
  expect(harness.model.controller.cards).toEqual(collection);
});

test('unmount aborts an unused initial request and discards a pending search before remount', async ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  const harness = createCardExplorerHarness();
  onTestFinished(() => {
    harness.dispose();
    vi.useRealTimers();
  });
  harness.mount();
  const first = harness.requestAt(0);
  harness.model.searchViewModel.setValue('bulba');

  harness.unmount();
  expect(first.signal?.aborted).toBe(true);
  harness.mount();
  expect(harness.requests).toHaveLength(2);
  expect(harness.model.searchViewModel.value).toBe('');

  await vi.advanceTimersByTimeAsync(300);
  expect(harness.model.controller.appliedQuery).toBe('');
  expect(harness.reportedErrors).toHaveLength(0);
});

test('resumes an initial download that was paused while the browser was offline', async ({
  onTestFinished,
}) => {
  const harness = createCardExplorerHarness();
  const wasOnline = onlineManager.isOnline();
  onlineManager.setOnline(false);
  onTestFinished(() => {
    harness.dispose();
    onlineManager.setOnline(wasOnline);
  });

  harness.mount();
  expect(harness.model.controller.loadState.status).toBe('paused');
  expect(harness.requests).toHaveLength(0);

  onlineManager.setOnline(true);
  await vi.waitFor(() => expect(harness.requests).toHaveLength(1));
  harness.requestAt(0).respond(collection);
  await vi.waitFor(() => expect(harness.model.controller.loadState.status).toBe('success'));
});

test('reports unexpected failures from the automatic load', async ({ onTestFinished }) => {
  const harness = createCardExplorerHarness();
  onTestFinished(harness.dispose);
  const failure = new TypeError('Unexpected adapter failure');
  harness.mount();
  harness.requestAt(0).reject(failure);

  await vi.waitFor(() => expect(harness.reportedErrors).toEqual([failure]));
  expect(harness.model.controller.loadState).toEqual({ status: 'error', error: failure });
});
