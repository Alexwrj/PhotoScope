import axios, { CanceledError, type AxiosRequestConfig, type AxiosResponse } from 'axios';
import { createQueryClient } from '@/core/query';
import { CardRepository } from '@/entities/card';
import { CardExplorerModel } from '@/pages/card-explorer';

type PendingRequest = {
  readonly signal: AxiosRequestConfig['signal'];
  progress(loaded: number, total: number): void;
  respond(data: unknown): void;
  reject(error: Error): void;
};

export const collection = [
  { id: 'base-001', localId: '001', name: 'Bulbasaur' },
  { id: 'base-025', localId: '025', name: 'Pikachu' },
];

export function createCardExplorerHarness() {
  const queryClient = createQueryClient();
  const requests: PendingRequest[] = [];
  const reportedErrors: unknown[] = [];
  const repository = new CardRepository(
    axios.create({
      adapter: (config) =>
        new Promise<AxiosResponse<unknown>>((resolve, reject) => {
          const { signal } = config;
          const abort = () => reject(new CanceledError());
          signal?.addEventListener?.('abort', abort, { once: true });

          requests.push({
            signal,
            progress(loaded, total) {
              config.onDownloadProgress?.({ loaded, total, bytes: loaded, lengthComputable: true });
            },
            respond(data) {
              signal?.removeEventListener?.('abort', abort);
              resolve({ config, data, status: 200, statusText: 'OK', headers: {} });
            },
            reject(error) {
              signal?.removeEventListener?.('abort', abort);
              reject(error);
            },
          });
        }),
    }),
  );
  const model = new CardExplorerModel(repository, queryClient, (error) => {
    reportedErrors.push(error);
  });
  let mounted = false;

  return {
    model,
    queryClient,
    requests,
    reportedErrors,
    requestAt(index: number) {
      const request = requests[index];
      if (!request) throw new Error(`Request ${index} has not started`);
      return request;
    },
    mount() {
      model.mount();
      mounted = true;
    },
    unmount() {
      model.unmount();
      mounted = false;
    },
    dispose() {
      if (mounted) model.unmount();
      queryClient.clear();
    },
  };
}
