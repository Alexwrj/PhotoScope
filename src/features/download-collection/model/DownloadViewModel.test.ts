import { onlineManager } from '@tanstack/query-core';
import { AxiosError } from 'axios';
import { autorun } from 'mobx';
import { expect, test, vi } from 'vitest';
import { cardCollectionQueryKey } from '@/entities/card';
import { createDownloadHarness, sampleCard } from '../test/createDownloadHarness';

test('prepares an idle presentation without starting work', ({ onTestFinished }) => {
  const { viewModel, queryClient, requests, dispose } = createDownloadHarness();
  onTestFinished(dispose);

  expect(viewModel.state).toEqual({
    kind: 'notice',
    message: 'Preparing collection…',
    tone: 'neutral',
    action: null,
  });
  expect(viewModel.cancel()).toBeUndefined();
  expect(viewModel.retry()).toBeUndefined();
  expect(requests).toHaveLength(0);
  expect(queryClient.getQueryState(cardCollectionQueryKey)).toBeUndefined();
});

test('reacts to byte progress and keeps the finishing message until the collection succeeds', async ({
  onTestFinished,
}) => {
  const { controller, viewModel, requestAt, dispose } = createDownloadHarness();
  onTestFinished(dispose);
  const observe = vi.fn();
  onTestFinished(autorun(() => observe(viewModel.state)));
  controller.subscribe();
  const load = controller.load();
  const request = requestAt(0);

  const action = viewModel.state.action;
  expect(action).toEqual({ label: 'Cancel', execute: viewModel.cancel });
  const downloading = {
    kind: 'progress',
    message: 'Downloading collection…',
    tone: 'neutral',
    action,
  };
  expect(observe).toHaveBeenLastCalledWith({ ...downloading, bytes: '0 B', percent: null });
  request.progress(128);
  expect(observe).toHaveBeenLastCalledWith({ ...downloading, bytes: '128 B', percent: null });
  request.progress(66_048, 1_258_291);
  expect(observe).toHaveBeenLastCalledWith({
    ...downloading,
    bytes: '64.5 KiB / 1.2 MiB',
    percent: 5,
  });
  request.progress(1_258_290, 1_258_291);
  expect(observe).toHaveBeenLastCalledWith({
    ...downloading,
    bytes: '1.2 MiB / 1.2 MiB',
    percent: 99,
  });
  request.progress(1_258_291, 1_258_291);
  expect(observe).toHaveBeenLastCalledWith({
    kind: 'progress',
    message: 'Finishing download…',
    tone: 'neutral',
    bytes: '1.2 MiB / 1.2 MiB',
    percent: 100,
    action,
  });
  expect(viewModel.state.action).toBe(action);
  request.respond([sampleCard]);
  await load;
  expect(observe).toHaveBeenLastCalledWith({
    kind: 'notice',
    message: '1 card loaded.',
    tone: 'success',
    action: null,
  });
});

test('cancels a paused load and retries with a successful empty collection', async ({
  onTestFinished,
}) => {
  const { controller, viewModel, requests, requestAt, reportedErrors, dispose } =
    createDownloadHarness();
  onTestFinished(dispose);
  const wasOnline = onlineManager.isOnline();
  onlineManager.setOnline(false);
  onTestFinished(() => onlineManager.setOnline(wasOnline));
  controller.subscribe();

  const load = controller.load();
  expect(viewModel.state).toEqual({
    kind: 'progress',
    message: 'Waiting for connection…',
    tone: 'neutral',
    bytes: '0 B',
    percent: null,
    action: { label: 'Cancel', execute: viewModel.cancel },
  });
  expect(requests).toHaveLength(0);
  const cancel = viewModel.cancel;
  expect(cancel()).toBeUndefined();
  await load;
  expect(viewModel.state).toEqual({
    kind: 'notice',
    message: 'Download cancelled.',
    tone: 'neutral',
    action: { label: 'Retry', execute: viewModel.retry },
  });

  onlineManager.setOnline(true);
  expect(viewModel.retry()).toBeUndefined();
  requestAt(0).respond([]);
  await vi.waitFor(() => {
    expect(viewModel.state).toEqual({
      kind: 'notice',
      message: '0 cards loaded.',
      tone: 'success',
      action: null,
    });
  });
  expect(reportedErrors).toHaveLength(0);
});

test('keeps expected failures in the load state and reports unexpected retry failures', async ({
  onTestFinished,
}) => {
  const { controller, viewModel, requestAt, reportedErrors, dispose } = createDownloadHarness();
  onTestFinished(dispose);
  controller.subscribe();
  const load = controller.load();
  requestAt(0).reject(new AxiosError('Private transport details'));
  await expect(load).resolves.toBeUndefined();
  const retry = viewModel.state.action;
  expect(retry).toEqual({ label: 'Retry', execute: viewModel.retry });
  expect(viewModel.state).toEqual({
    kind: 'notice',
    message: 'Couldn’t load the collection. Try again.',
    tone: 'error',
    action: retry,
  });

  expect(viewModel.retry()).toBeUndefined();
  const expected = new AxiosError('Another expected transport failure');
  requestAt(1).reject(expected);
  await vi.waitFor(() => {
    expect(controller.loadState).toEqual({ status: 'error', error: expected });
  });
  expect(reportedErrors).toHaveLength(0);
  expect(viewModel.state.action).toBe(retry);

  expect(retry?.execute()).toBeUndefined();
  const unexpected = new TypeError('Unexpected adapter failure');
  requestAt(2).reject(unexpected);
  await vi.waitFor(() => expect(reportedErrors).toHaveLength(1));
  expect(reportedErrors[0]).toBe(unexpected);
  expect(viewModel.state.message).toBe('Couldn’t load the collection. Try again.');
});

test('reports an unexpected cancellation rejection from the controller', async ({
  onTestFinished,
}) => {
  const { controller, viewModel, queryClient, reportedErrors, dispose } = createDownloadHarness();
  onTestFinished(dispose);
  controller.subscribe();
  const load = controller.load();
  const error = new Error('Unexpected cancellation failure');
  const cancelQueries = vi.spyOn(queryClient, 'cancelQueries').mockRejectedValueOnce(error);
  onTestFinished(() => {
    cancelQueries.mockRestore();
  });

  expect(viewModel.cancel()).toBeUndefined();
  await vi.waitFor(() => expect(reportedErrors).toHaveLength(1));
  expect(reportedErrors[0]).toBe(error);

  dispose();
  await load;
});

test('disposing the test graph releases its observer, active request and cache', async ({
  onTestFinished,
}) => {
  const { controller, queryClient, requestAt, reportedErrors, dispose } = createDownloadHarness();
  onTestFinished(dispose);
  controller.subscribe();
  const load = controller.load();
  const request = requestAt(0);
  const query = queryClient.getQueryCache().find({ queryKey: cardCollectionQueryKey });
  expect(query?.getObserversCount()).toBe(1);

  dispose();
  await expect(load).resolves.toBeUndefined();
  expect(query?.getObserversCount()).toBe(0);
  expect(request.signal?.aborted).toBe(true);
  expect(queryClient.getQueryState(cardCollectionQueryKey)).toBeUndefined();
  expect(reportedErrors).toHaveLength(0);
});
