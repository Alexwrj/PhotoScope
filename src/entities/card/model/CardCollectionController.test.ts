import { onlineManager } from '@tanstack/query-core';
import axios, { AxiosError, type AxiosRequestConfig, type AxiosResponse } from 'axios';
import { autorun } from 'mobx';
import { expect, test, vi } from 'vitest';
import { ZodError } from 'zod';
import { createQueryClient } from '@/core/query';
import {
  CardCollectionController,
  CardRepository,
  cardCollectionQueryKey,
  type Card,
} from '../index';

const bulbasaur: Card = { id: 'base-001', localId: '001', name: 'Bulbasaur' };
const pikachu: Card = { id: 'base-025', localId: 25, name: 'Pikachu' };
const EMPTY_PROGRESS = { loadedBytes: 0, totalBytes: null };
const STALE_BY = 6 * 60_000;

type PendingRequest = {
  signal: AxiosRequestConfig['signal'];
  progress(loaded: number, total?: number): void;
  respond(data: unknown): void;
  reject(error: Error): void;
};

function createHarness(onTestFinished: (cleanup: () => void) => void) {
  const queryClient = createQueryClient();
  const requests: PendingRequest[] = [];
  const controllers: CardCollectionController[] = [];
  let onRequest: ((request: PendingRequest) => void) | undefined;

  const repository = new CardRepository(
    axios.create({
      baseURL: 'https://api.example.test',
      adapter: (config) =>
        new Promise<AxiosResponse<unknown>>((resolve, reject) => {
          const request: PendingRequest = {
            signal: config.signal,
            progress(loaded, total) {
              config.onDownloadProgress?.({
                loaded,
                bytes: loaded,
                lengthComputable: total !== undefined,
                ...(total === undefined ? {} : { total }),
              });
            },
            respond(data) {
              resolve({ config, data, status: 200, statusText: 'OK', headers: {} });
            },
            reject,
          };

          requests.push(request);
          onRequest?.(request);
          onRequest = undefined;
        }),
    }),
  );

  onTestFinished(() => {
    controllers.forEach((controller) => controller.unsubscribe());
    queryClient.clear();
  });

  return {
    queryClient,
    repository,
    requests,
    createController() {
      const controller = new CardCollectionController(repository, queryClient);
      controllers.push(controller);
      return controller;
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
    seedStaleCache(cards: readonly Card[]) {
      queryClient.setQueryData(cardCollectionQueryKey, cards, { updatedAt: Date.now() - STALE_BY });
    },
  };
}

test('deduplicates loads, uses fresh cache and resets progress only on a real refresh', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const controller = harness.createController();
  controller.subscribe();
  expect(controller.loadState).toEqual({ status: 'idle' });

  const firstLoad = controller.load();
  const first = harness.requestAt(0);
  expect(controller.loadState).toEqual({ status: 'loading', progress: EMPTY_PROGRESS });
  first.progress(12);
  expect(controller.loadState).toEqual({
    status: 'loading',
    progress: { loadedBytes: 12, totalBytes: null },
  });

  const secondLoad = controller.load();
  expect(harness.requests).toHaveLength(1);
  expect(controller.loadState).toEqual({
    status: 'loading',
    progress: { loadedBytes: 12, totalBytes: null },
  });
  first.progress(24, 40);
  first.respond([bulbasaur]);
  await Promise.all([firstLoad, secondLoad]);
  expect(controller.cards).toBe(harness.queryClient.getQueryData(cardCollectionQueryKey));
  expect(controller.hasLoadedData).toBe(true);
  expect(controller.loadState).toEqual({ status: 'success' });

  await controller.load();
  expect(harness.requests).toHaveLength(1);
  expect(controller.loadState).toEqual({ status: 'success' });

  harness.seedStaleCache([bulbasaur]);
  const refresh = controller.load();
  expect(controller.loadState).toEqual({ status: 'loading', progress: EMPTY_PROGRESS });
  harness.requestAt(1).respond([pikachu]);
  await refresh;
  expect(controller.cards).toEqual([pikachu]);
});

test('treats a successfully loaded empty collection as data', async ({ onTestFinished }) => {
  const harness = createHarness(onTestFinished);
  const controller = harness.createController();
  controller.subscribe();
  expect(controller.hasLoadedData).toBe(false);

  const load = controller.load();
  harness.requestAt(0).respond([]);
  await load;

  expect(controller.hasLoadedData).toBe(true);
  expect(controller.cards).toEqual([]);
  expect(controller.loadState).toEqual({ status: 'success' });
});

test('exposes an expected error, retries on demand and retains data after a failed refresh', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const controller = harness.createController();
  controller.subscribe();
  const error = new AxiosError('Service unavailable', AxiosError.ERR_BAD_RESPONSE);

  const firstLoad = controller.load();
  harness.requestAt(0).reject(error);
  await expect(firstLoad).resolves.toBeUndefined();
  expect(controller.loadState).toEqual({ status: 'error', error });
  expect(controller.hasLoadedData).toBe(false);
  expect(harness.requests).toHaveLength(1);

  const retry = controller.load();
  harness.requestAt(1).respond([bulbasaur]);
  await retry;
  expect(controller.loadState).toEqual({ status: 'success' });
  expect(controller.hasLoadedData).toBe(true);

  await harness.queryClient.invalidateQueries({
    queryKey: cardCollectionQueryKey,
    refetchType: 'none',
  });
  const previous = controller.cards;
  const refresh = controller.load();
  harness.requestAt(2).reject(error);
  await refresh;
  expect(controller.loadState).toEqual({ status: 'error', error });
  expect(controller.cards).toBe(previous);
  expect(controller.hasLoadedData).toBe(true);

  controller.unsubscribe();
  controller.subscribe();
  expect(controller.loadState).toEqual({ status: 'error', error });
  expect(harness.requests).toHaveLength(3);

  const retryRefresh = controller.load();
  expect(controller.cards).toBe(previous);
  harness.requestAt(3).respond([pikachu]);
  await retryRefresh;
  expect(controller.cards).toEqual([pikachu]);
  expect(controller.loadState).toEqual({ status: 'success' });
});

test('keeps validation failure visible even after all bytes arrived', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const controller = harness.createController();
  controller.subscribe();

  const load = controller.load();
  const request = harness.requestAt(0);
  request.progress(80, 80);
  expect(controller.hasLoadedData).toBe(false);
  expect(controller.loadState).toEqual({
    status: 'loading',
    progress: { loadedBytes: 80, totalBytes: 80 },
  });
  request.respond([{ id: 'invalid' }]);
  await expect(load).resolves.toBeUndefined();

  expect(controller.hasLoadedData).toBe(false);
  expect(controller.loadState).toEqual({ status: 'error', error: expect.any(ZodError) });
});

test('lets an unexpected programming error reject load', async ({ onTestFinished }) => {
  const harness = createHarness(onTestFinished);
  const controller = harness.createController();
  controller.subscribe();

  const load = controller.load();
  const error = new TypeError('Unexpected adapter failure');
  harness.requestAt(0).reject(error);
  await expect(load).rejects.toBe(error);
});

test('cancels a refresh and immediately starts a new load without losing cached data or progress', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const controller = harness.createController();
  controller.subscribe();
  await controller.cancel();
  expect(controller.loadState).toEqual({ status: 'idle' });

  harness.seedStaleCache([bulbasaur]);
  const previous = controller.cards;
  const load = controller.load();
  const first = harness.requestAt(0);
  first.progress(12, 40);
  const cancel = controller.cancel();
  expect(first.signal?.aborted).toBe(true);
  expect(controller.loadState).toEqual({ status: 'cancelled' });
  expect(controller.cards).toBe(previous);

  const retry = controller.load();
  expect(controller.loadState).toEqual({ status: 'loading', progress: EMPTY_PROGRESS });
  const second = harness.requestAt(1);
  second.progress(7, 100);
  first.progress(40, 40);
  first.respond([bulbasaur]);
  await Promise.all([cancel, load]);
  expect(controller.loadState).toEqual({
    status: 'loading',
    progress: { loadedBytes: 7, totalBytes: 100 },
  });

  second.respond([pikachu]);
  await retry;
  expect(controller.cards).toEqual([pikachu]);
  expect(controller.loadState).toEqual({ status: 'success' });
});

test('can resubscribe after the last observer leaves during an incomplete load', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const controller = harness.createController();
  controller.subscribe();

  const load = controller.load();
  const first = harness.requestAt(0);
  controller.unsubscribe();
  expect(first.signal?.aborted).toBe(true);
  first.respond([bulbasaur]);
  await expect(load).resolves.toBeUndefined();

  controller.subscribe();
  expect(harness.requests).toHaveLength(1);
  expect(controller.loadState).toEqual({ status: 'idle' });

  const retry = controller.load();
  harness.requestAt(1).respond([pikachu]);
  await retry;
  expect(controller.cards).toEqual([pikachu]);
});

test('shares the request and data while preserving local progress and search', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const first = harness.createController();
  const second = harness.createController();
  first.subscribe();
  second.subscribe();
  first.applyQuery('bulb');
  second.applyQuery('25');
  expect(harness.requests).toHaveLength(0);

  const firstLoad = first.load();
  const secondLoad = second.load();
  const request = harness.requestAt(0);
  request.progress(18, 30);
  expect(harness.requests).toHaveLength(1);
  expect(first.loadState).toEqual({
    status: 'loading',
    progress: { loadedBytes: 18, totalBytes: 30 },
  });
  expect(second.loadState).toEqual({ status: 'loading', progress: EMPTY_PROGRESS });

  first.unsubscribe();
  expect(request.signal?.aborted).toBe(false);
  request.progress(21, 30);
  first.subscribe();
  expect(first.loadState).toEqual({
    status: 'loading',
    progress: { loadedBytes: 21, totalBytes: 30 },
  });
  request.respond([bulbasaur, pikachu]);
  await Promise.all([firstLoad, secondLoad]);
  expect(first.cards).toBe(second.cards);
  expect(first.appliedQuery).toBe('bulb');
  expect(first.filteredCards).toEqual([bulbasaur]);
  expect(second.appliedQuery).toBe('25');
  expect(second.filteredCards).toEqual([pikachu]);

  const observe = vi.fn();
  onTestFinished(autorun(() => observe(first.filteredCards)));
  harness.queryClient.setQueryData(cardCollectionQueryKey, [pikachu]);
  expect(observe).toHaveBeenLastCalledWith([]);
  expect(first.appliedQuery).toBe('bulb');
  expect(second.filteredCards).toEqual([pikachu]);
  first.applyQuery(' PI ');
  expect(observe).toHaveBeenLastCalledWith([pikachu]);
  expect(second.appliedQuery).toBe('25');
  expect(harness.requests).toHaveLength(1);

  harness.seedStaleCache([pikachu]);
  const refresh = second.load();
  expect(first.loadState).toEqual({ status: 'loading', progress: EMPTY_PROGRESS });
  expect(first.hasLoadedData).toBe(true);
  harness.requestAt(1).respond([pikachu]);
  await refresh;
});

test.for([
  { receivedProgress: false, expectedProgress: EMPTY_PROGRESS },
  { receivedProgress: true, expectedProgress: { loadedBytes: 12, totalBytes: 40 } },
])(
  'reconnects to a refresh started while unsubscribed (received progress: $receivedProgress)',
  async ({ receivedProgress, expectedProgress }, { onTestFinished }) => {
    const harness = createHarness(onTestFinished);
    const first = harness.createController();
    const second = harness.createController();
    first.subscribe();
    second.subscribe();

    const load = first.load();
    const initialRequest = harness.requestAt(0);
    initialRequest.progress(20, 20);
    initialRequest.respond([bulbasaur]);
    await load;
    harness.seedStaleCache([bulbasaur]);
    first.unsubscribe();

    const refresh = first.load();
    const request = harness.requestAt(1);
    if (receivedProgress) request.progress(12, 40);
    first.subscribe();
    expect(first.loadState).toEqual({ status: 'loading', progress: expectedProgress });
    expect(second.loadState).toEqual({ status: 'loading', progress: EMPTY_PROGRESS });
    request.respond([pikachu]);
    await refresh;
  },
);

test('a different subscriber can cancel the shared request without marking the initiator cancelled', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const first = harness.createController();
  const second = harness.createController();
  first.subscribe();
  second.subscribe();

  const load = first.load();
  const request = harness.requestAt(0);
  await second.cancel();
  expect(request.signal?.aborted).toBe(true);
  request.respond([bulbasaur]);
  await load;

  second.unsubscribe();
  second.subscribe();
  expect(first.loadState).toEqual({ status: 'idle' });
  expect(second.loadState).toEqual({ status: 'cancelled' });
  expect(second.hasLoadedData).toBe(false);
  expect(harness.requests).toHaveLength(1);
});

test('a later shared success supersedes a local cancellation even across resubscription', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const first = harness.createController();
  const second = harness.createController();
  first.subscribe();
  second.subscribe();

  const load = first.load();
  const cancelled = harness.requestAt(0);
  await first.cancel();
  cancelled.respond([bulbasaur]);
  await load;
  expect(first.loadState).toEqual({ status: 'cancelled' });
  first.unsubscribe();

  const sharedLoad = second.load();
  harness.requestAt(1).respond([pikachu]);
  await sharedLoad;

  first.subscribe();
  expect(first.cards).toBe(second.cards);
  expect(first.loadState).toEqual({ status: 'success' });
});

test('returns success from a fresh cache after a cancelled refresh without fetching again', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const controller = harness.createController();
  const updatedAt = Date.now();
  const cards = [bulbasaur];
  controller.subscribe();
  harness.queryClient.setQueryData(cardCollectionQueryKey, cards, { updatedAt });
  await harness.queryClient.invalidateQueries({
    queryKey: cardCollectionQueryKey,
    refetchType: 'none',
  });

  const refresh = controller.load();
  const request = harness.requestAt(0);
  await controller.cancel();
  request.respond(cards);
  await refresh;
  expect(controller.loadState).toEqual({ status: 'cancelled' });
  expect(controller.hasLoadedData).toBe(true);

  harness.queryClient.setQueryData(cardCollectionQueryKey, cards, { updatedAt });
  expect(controller.loadState).toEqual({ status: 'cancelled' });
  await controller.load();
  expect(harness.requests).toHaveLength(1);
  expect(controller.cards).toEqual(cards);
  expect(controller.loadState).toEqual({ status: 'success' });
});

test('uses the original fresh cache after cancelling a forced refresh', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const controller = harness.createController();
  controller.subscribe();
  const cards = harness.queryClient.setQueryData(cardCollectionQueryKey, [bulbasaur]);

  const refresh = harness.queryClient.query({
    queryKey: cardCollectionQueryKey,
    staleTime: 0,
    queryFn: ({ signal }) => harness.repository.loadCollection({ signal }),
  });
  const request = harness.requestAt(0);
  await controller.cancel();
  expect(request.signal?.aborted).toBe(true);
  request.respond([pikachu]);
  await expect(refresh).resolves.toBe(cards);
  expect(controller.loadState).toEqual({ status: 'cancelled' });

  await controller.load();
  expect(controller.loadState).toEqual({ status: 'success' });
  expect(controller.cards).toBe(cards);
  expect(harness.requests).toHaveLength(1);
});

test('ignores a late progress callback from a completed request after a refresh starts', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const controller = harness.createController();
  controller.subscribe();

  const load = controller.load();
  const completed = harness.requestAt(0);
  completed.respond([bulbasaur]);
  await load;
  expect(completed.signal?.aborted).toBe(false);

  harness.seedStaleCache([bulbasaur]);
  const refresh = controller.load();
  const current = harness.requestAt(1);
  current.progress(8, 24);
  completed.progress(30, 30);
  expect(controller.loadState).toEqual({
    status: 'loading',
    progress: { loadedBytes: 8, totalBytes: 24 },
  });
  current.respond([pikachu]);
  await refresh;
});

test('cancels a paused load before the transport starts', async ({ onTestFinished }) => {
  const harness = createHarness(onTestFinished);
  const wasOnline = onlineManager.isOnline();
  onlineManager.setOnline(false);
  onTestFinished(() => onlineManager.setOnline(wasOnline));

  const controller = harness.createController();
  controller.subscribe();
  const load = controller.load();
  expect(controller.loadState).toEqual({ status: 'paused', progress: EMPTY_PROGRESS });

  await controller.cancel();
  await expect(load).resolves.toBeUndefined();
  expect(controller.loadState).toEqual({ status: 'cancelled' });
  expect(harness.requests).toHaveLength(0);
});

test('keeps progress with the initiator when another subscriber joins a paused load', async ({
  onTestFinished,
}) => {
  const harness = createHarness(onTestFinished);
  const wasOnline = onlineManager.isOnline();
  harness.queryClient.mount();
  onTestFinished(() => {
    harness.queryClient.unmount();
    onlineManager.setOnline(wasOnline);
  });

  const first = harness.createController();
  const second = harness.createController();
  first.subscribe();
  const firstLoad = first.load();
  const initialRequest = harness.requestAt(0);
  initialRequest.progress(20, 20);
  initialRequest.respond([bulbasaur]);
  await firstLoad;

  harness.seedStaleCache([bulbasaur]);
  onlineManager.setOnline(false);
  const load = first.load();
  expect(harness.requests).toHaveLength(1);
  expect(first.loadState).toEqual({ status: 'paused', progress: EMPTY_PROGRESS });
  second.subscribe();
  expect(second.loadState).toEqual({ status: 'paused', progress: EMPTY_PROGRESS });

  const started = harness.nextRequest();
  onlineManager.setOnline(true);
  const request = await Promise.race([started, load.then(() => null)]);
  if (!request) throw new Error('The resumed load settled before invoking the repository');
  expect(first.loadState).toEqual({ status: 'loading', progress: EMPTY_PROGRESS });
  request.progress(9, 20);
  expect(first.loadState).toEqual({
    status: 'loading',
    progress: { loadedBytes: 9, totalBytes: 20 },
  });
  expect(second.loadState).toEqual({ status: 'loading', progress: EMPTY_PROGRESS });
  request.respond([bulbasaur]);
  await load;
});
