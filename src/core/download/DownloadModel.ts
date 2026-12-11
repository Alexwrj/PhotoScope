import { action, makeObservable, observable, observableRef } from 'mobx';

export type DownloadProgress = {
  readonly loadedBytes: number;
  readonly totalBytes: number | null;
};

const EMPTY_PROGRESS: DownloadProgress = { loadedBytes: 0, totalBytes: null };

export class DownloadModel {
  progress = EMPTY_PROGRESS;
  isCancelled = false;

  private activeOperation: { readonly signal: AbortSignal } | undefined;

  constructor() {
    makeObservable(this, {
      progress: observableRef,
      isCancelled: observable,
      track: action,
      resetIfInactive: action,
      markCancelled: action,
      clearCancellation: action,
    });
  }

  async track<T>(
    signal: AbortSignal,
    execute: (onProgress: (progress: DownloadProgress) => void) => Promise<T>,
  ): Promise<T> {
    const operation = { signal };
    this.activeOperation = operation;
    this.progress = EMPTY_PROGRESS;
    this.clearCancellation();

    try {
      return await execute(
        action((progress) => {
          if (this.activeOperation === operation && !signal.aborted && !this.isCancelled) {
            this.progress = progress;
          }
        }),
      );
    } finally {
      // The next operation may have started before this transport settled.
      if (this.activeOperation === operation) this.activeOperation = undefined;
    }
  }

  resetIfInactive(): void {
    if (this.activeOperation && !this.activeOperation.signal.aborted) return;

    this.progress = EMPTY_PROGRESS;
    this.clearCancellation();
  }

  markCancelled(): void {
    this.isCancelled = true;
  }

  clearCancellation(): void {
    this.isCancelled = false;
  }
}
