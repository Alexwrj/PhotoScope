import type { DownloadProgress } from '@/core/download';

export type CollectionLoadState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading'; readonly progress: DownloadProgress }
  | { readonly status: 'paused'; readonly progress: DownloadProgress }
  | { readonly status: 'success' }
  | { readonly status: 'cancelled' }
  | { readonly status: 'error'; readonly error: unknown };
