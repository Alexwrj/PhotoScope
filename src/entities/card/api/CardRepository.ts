import { isAxiosError, type AxiosInstance, type AxiosRequestConfig } from 'axios';
import { ZodError } from 'zod';
import type { DownloadProgress } from '@/core/download';
import { cardCollectionSchema, type Card } from '../model/card.schema';
import { cardCollectionRequest } from './cardCollectionQuery';

export type LoadCardsOptions = {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: DownloadProgress) => void;
};

export function isCardCollectionLoadError(error: unknown): boolean {
  return isAxiosError(error) || error instanceof ZodError;
}

export class CardRepository {
  constructor(private readonly httpClient: AxiosInstance) {}

  async loadCollection({ signal, onProgress }: LoadCardsOptions = {}): Promise<readonly Card[]> {
    const config: AxiosRequestConfig<unknown> = { params: cardCollectionRequest.params };

    if (signal) {
      config.signal = signal;
    }

    if (onProgress) {
      config.onDownloadProgress = ({ loaded, total, lengthComputable }) => {
        if (signal?.aborted) return;

        const canCalculateProgress =
          lengthComputable &&
          total !== undefined &&
          Number.isFinite(total) &&
          total > 0 &&
          loaded >= 0 &&
          loaded <= total;

        onProgress({ loadedBytes: loaded, totalBytes: canCalculateProgress ? total : null });
      };
    }

    const { data } = await this.httpClient.get<unknown>(cardCollectionRequest.path, config);
    return cardCollectionSchema.parse(data);
  }
}
