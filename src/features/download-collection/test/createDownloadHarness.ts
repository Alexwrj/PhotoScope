import axios, { CanceledError, type AxiosRequestConfig, type AxiosResponse } from 'axios';
import { createQueryClient } from '@/core/query';
import { CardCollectionController, CardRepository } from '@/entities/card';
import { DownloadViewModel } from '../model/DownloadViewModel';

type PendingRequest = {
  readonly signal: AxiosRequestConfig['signal'];
  progress(loaded: number, total?: number): void;
  respond(data: unknown): void;
  reject(error: Error): void;
};

export const sampleCard = { id: 'base-025', localId: 25, name: 'Pikachu' };

export function createDownloadHarness() {
  const queryClient = createQueryClient();
  const requests: PendingRequest[] = [];
  const reportedErrors: unknown[] = [];
  const repository = new CardRepository(
    axios.create({
      baseURL: 'https://api.example.test',
      adapter: (config) =>
        new Promise<AxiosResponse<unknown>>((resolve, reject) => {
          const { signal } = config;
          const abort = () => reject(new CanceledError());
          signal?.addEventListener?.('abort', abort, { once: true });

          requests.push({
            signal,
            progress(loaded, total) {
              config.onDownloadProgress?.({
                loaded,
                bytes: loaded,
                lengthComputable: total !== undefined,
                ...(total === undefined ? {} : { total }),
              });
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
  const controller = new CardCollectionController(repository, queryClient);
  const viewModel = new DownloadViewModel(controller, (error) => {
    reportedErrors.push(error);
  });

  return {
    controller,
    viewModel,
    queryClient,
    requests,
    reportedErrors,
    dispose() {
      controller.unsubscribe();
      queryClient.clear();
    },
    requestAt(index: number) {
      const request = requests[index];
      if (!request) throw new Error(`Request ${index} has not started`);
      return request;
    },
  };
}
