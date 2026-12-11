import { autorun } from 'mobx';
import { expect, test, vi } from 'vitest';
import { DownloadModel, type DownloadProgress } from './index';

const EMPTY_PROGRESS = { loadedBytes: 0, totalBytes: null };

function startDownload(model: DownloadModel, signal: AbortSignal) {
  let progress: ((value: DownloadProgress) => void) | undefined;
  let finish: (() => void) | undefined;
  const result = model.track(
    signal,
    (onProgress) =>
      new Promise<void>((resolve) => {
        progress = onProgress;
        finish = resolve;
      }),
  );

  if (!progress || !finish) throw new Error('The operation has not started');
  return { progress, finish, result };
}

test('observes both progress formats and clears bytes and cancellation on a new operation', async ({
  onTestFinished,
}) => {
  const model = new DownloadModel();
  const observe = vi.fn();
  onTestFinished(autorun(() => observe(model.progress, model.isCancelled)));

  const first = startDownload(model, new AbortController().signal);
  const unknownSize = { loadedBytes: 40, totalBytes: null };
  first.progress(unknownSize);
  const knownSize = { loadedBytes: 64, totalBytes: 128 };
  first.progress(knownSize);
  model.resetUnlessTracking();
  expect(model.progress).toBe(knownSize);
  first.finish();
  await first.result;

  model.markCancelled();
  first.progress({ loadedBytes: 128, totalBytes: 128 });
  const second = startDownload(model, new AbortController().signal);
  expect(observe.mock.calls).toEqual([
    [EMPTY_PROGRESS, false],
    [unknownSize, false],
    [knownSize, false],
    [knownSize, true],
    [EMPTY_PROGRESS, false],
  ]);
  second.finish();
  await second.result;
});

test('ignores callbacks after transport abort without recording user cancellation', async () => {
  const model = new DownloadModel();
  const controller = new AbortController();
  const download = startDownload(model, controller.signal);
  const lastProgress = { loadedBytes: 12, totalBytes: 40 };
  download.progress(lastProgress);

  controller.abort();
  download.progress({ loadedBytes: 20, totalBytes: 40 });
  expect(model.progress).toBe(lastProgress);
  expect(model.isCancelled).toBe(false);

  model.resetUnlessTracking();
  expect(model.progress).toEqual(EMPTY_PROGRESS);
  download.finish();
  await download.result;
});

test('ignores callbacks and completion of a cancelled operation during an immediate retry', async () => {
  const model = new DownloadModel();
  const controller = new AbortController();
  const first = startDownload(model, controller.signal);
  first.progress({ loadedBytes: 10, totalBytes: 20 });

  model.markCancelled();
  first.progress({ loadedBytes: 20, totalBytes: 20 });
  expect(model.progress.loadedBytes).toBe(10);
  controller.abort();
  const second = startDownload(model, new AbortController().signal);
  expect(model.progress).toEqual(EMPTY_PROGRESS);
  expect(model.isCancelled).toBe(false);

  second.progress({ loadedBytes: 14, totalBytes: null });
  first.progress({ loadedBytes: 20, totalBytes: 20 });
  first.finish();
  await first.result;
  model.resetUnlessTracking();
  expect(model.progress).toEqual({ loadedBytes: 14, totalBytes: null });

  second.progress({ loadedBytes: 32, totalBytes: 40 });
  second.finish();
  await second.result;
  second.progress({ loadedBytes: 40, totalBytes: 40 });
  expect(model.progress).toEqual({ loadedBytes: 32, totalBytes: 40 });
});
