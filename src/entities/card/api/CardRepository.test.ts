import axios, {
  AxiosError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { expect, test, vi } from 'vitest';
import { ZodError } from 'zod';
import { CardRepository, cardCollectionQueryKey } from '../index';

const card = { id: '30th-001', localId: '001', name: 'Exeggcute' };

function createRepository(adapter: AxiosAdapter): CardRepository {
  return new CardRepository(axios.create({ baseURL: 'https://api.example.test', adapter }));
}

function response(
  config: InternalAxiosRequestConfig,
  data: unknown,
  status = 200,
): AxiosResponse<unknown> {
  return { config, data, status, statusText: '', headers: {} };
}

test('requests the approved collection with its signal and returns a ready thumbnail URL', async () => {
  const { signal } = new AbortController();
  const image = 'https://assets.tcgdex.net/en/me/30th/001';
  const repository = createRepository(async (config) => {
    expect(config).toMatchObject({
      method: 'get',
      url: '/v2/en/cards',
      params: {
        'pagination:page': 1,
        'pagination:itemsPerPage': 7_500,
        'sort:field': 'id',
        'sort:order': 'ASC',
      },
    });
    expect(config.signal).toBe(signal);
    expect(cardCollectionQueryKey).toEqual(['tcgdex', config.url, config.params]);

    return response(config, [{ ...card, image }]);
  });

  const cards = await repository.loadCollection({ signal });

  expect(cards).toEqual([{ ...card, thumbnailUrl: `${image}/low.webp` }]);
  expect(Object.isFrozen(cards)).toBe(true);
  expect(Object.isFrozen(cards[0])).toBe(true);
});

test('reports actual loaded bytes and uses null for unknown or unsuitable totals', async () => {
  const onProgress = vi.fn();
  const repository = createRepository(async (config) => {
    config.onDownloadProgress?.({ loaded: 10, bytes: 10, total: 40, lengthComputable: true });
    config.onDownloadProgress?.({ loaded: 20, bytes: 10, lengthComputable: false });
    config.onDownloadProgress?.({ loaded: 30, bytes: 10, total: 40, lengthComputable: false });
    config.onDownloadProgress?.({ loaded: 40, bytes: 10, total: 0, lengthComputable: true });
    config.onDownloadProgress?.({ loaded: 50, bytes: 10, total: 40, lengthComputable: true });
    config.onDownloadProgress?.({ loaded: 60, bytes: 10, total: Infinity, lengthComputable: true });

    return response(config, [card]);
  });

  await repository.loadCollection({ onProgress });

  expect(onProgress.mock.calls).toEqual([
    [{ loadedBytes: 10, totalBytes: 40 }],
    [{ loadedBytes: 20, totalBytes: null }],
    [{ loadedBytes: 30, totalBytes: null }],
    [{ loadedBytes: 40, totalBytes: null }],
    [{ loadedBytes: 50, totalBytes: null }],
    [{ loadedBytes: 60, totalBytes: null }],
  ]);
});

test('preserves Axios cancellation and suppresses progress after abort', async () => {
  const controller = new AbortController();
  const onProgress = vi.fn();
  const repository = createRepository(async (config) => {
    config.onDownloadProgress?.({ loaded: 10, bytes: 10, total: 30, lengthComputable: true });
    controller.abort();
    config.onDownloadProgress?.({ loaded: 20, bytes: 10, total: 30, lengthComputable: true });

    return response(config, [card]);
  });

  await expect(
    repository.loadCollection({ signal: controller.signal, onProgress }),
  ).rejects.toMatchObject({ name: 'CanceledError', code: 'ERR_CANCELED' });
  expect(onProgress.mock.calls).toEqual([[{ loadedBytes: 10, totalBytes: 30 }]]);
});

test('rejects an invalid collection even after the transfer completes', async () => {
  const onProgress = vi.fn();
  const repository = createRepository(async (config) => {
    config.onDownloadProgress?.({ loaded: 20, bytes: 20, total: 20, lengthComputable: true });
    return response(config, [card, { id: '30th-002' }]);
  });

  await expect(repository.loadCollection({ onProgress })).rejects.toBeInstanceOf(ZodError);
  expect(onProgress.mock.calls).toEqual([[{ loadedBytes: 20, totalBytes: 20 }]]);
});

test('propagates the original Axios HTTP error', async () => {
  const failure = new AxiosError('Service unavailable', AxiosError.ERR_BAD_RESPONSE);
  const repository = createRepository(async (config) => {
    failure.response = response(config, null, 503);
    throw failure;
  });

  await expect(repository.loadCollection()).rejects.toBe(failure);
});
