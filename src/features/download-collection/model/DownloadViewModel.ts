import { computed, makeObservable } from 'mobx';
import type { CardCollectionController, DownloadProgress } from '@/entities/card';

/** Reports an unexpected command failure synchronously without throwing. */
export type ErrorReporter = (error: unknown) => void;

type DownloadAction = {
  readonly label: string;
  readonly execute: () => void;
};

type DownloadViewState =
  | {
      readonly kind: 'progress';
      readonly message: string;
      readonly tone: 'neutral';
      readonly bytes: string;
      readonly percent: number | null;
      readonly action: DownloadAction;
    }
  | {
      readonly kind: 'notice';
      readonly message: string;
      readonly tone: 'neutral' | 'success' | 'error';
      readonly action: DownloadAction | null;
    };

const BYTE_UNITS = ['KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
const byteFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const countFormat = new Intl.NumberFormat('en-US');

function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 'B';

  for (const nextUnit of BYTE_UNITS) {
    if (value < 1024) break;
    value /= 1024;
    unit = nextUnit;
  }

  return `${byteFormat.format(value)} ${unit}`;
}

function presentProgress({ loadedBytes, totalBytes }: DownloadProgress) {
  const received = formatBytes(loadedBytes);

  if (totalBytes === null || !Number.isFinite(totalBytes) || totalBytes <= 0) {
    return { bytes: received, percent: null };
  }

  const percent =
    loadedBytes >= totalBytes
      ? 100
      : Math.max(0, Math.min(99, Math.floor((loadedBytes / totalBytes) * 100)));

  return { bytes: `${received} / ${formatBytes(totalBytes)}`, percent };
}

export class DownloadViewModel {
  readonly cancel = (): void => {
    if (this.state.action === this.cancelAction) {
      void this.controller.cancel().catch(this.reportError);
    }
  };

  readonly retry = (): void => {
    if (this.state.action === this.retryAction) {
      void this.controller.load().catch(this.reportError);
    }
  };

  private readonly cancelAction: DownloadAction = { label: 'Cancel', execute: this.cancel };
  private readonly retryAction: DownloadAction = { label: 'Retry', execute: this.retry };

  constructor(
    private readonly controller: CardCollectionController,
    private readonly reportError: ErrorReporter,
  ) {
    makeObservable(this, { state: computed });
  }

  get state(): DownloadViewState {
    const state = this.controller.loadState;

    switch (state.status) {
      case 'idle':
        return { kind: 'notice', message: 'Preparing collection…', tone: 'neutral', action: null };
      case 'loading':
      case 'paused': {
        const progress = presentProgress(state.progress);
        let message = 'Downloading collection…';
        if (state.status === 'paused') message = 'Waiting for connection…';
        else if (progress.percent === 100) message = 'Finishing download…';

        return {
          kind: 'progress',
          message,
          tone: 'neutral',
          ...progress,
          action: this.cancelAction,
        };
      }
      case 'success': {
        const count = this.controller.cards.length;
        const noun = count === 1 ? 'card' : 'cards';
        return {
          kind: 'notice',
          message: `${countFormat.format(count)} ${noun} loaded.`,
          tone: 'success',
          action: null,
        };
      }
      case 'cancelled':
        return {
          kind: 'notice',
          message: 'Download cancelled.',
          tone: 'neutral',
          action: this.retryAction,
        };
      case 'error':
        return {
          kind: 'notice',
          message: 'Couldn’t load the collection. Try again.',
          tone: 'error',
          action: this.retryAction,
        };
    }
  }
}
