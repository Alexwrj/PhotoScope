import type { QueryClient } from '@tanstack/query-core';
import { action, computed, makeObservable, observable } from 'mobx';
import { DownloadModel } from '@/core/download';
import { ReactiveQuery } from '@/core/query';
import { isCardCollectionLoadError, type CardRepository } from '../api/CardRepository';
import { cardCollectionQueryKey } from '../api/cardCollectionQuery';
import type { Card } from './card.schema';
import type { CollectionLoadState } from './CollectionLoadState';
import { filterCards } from './filterCards';

const EMPTY_CARDS: readonly Card[] = [];

export class CardCollectionController {
  private readonly download = new DownloadModel();
  private readonly query: ReactiveQuery<readonly Card[]>;

  private searchQuery = '';

  constructor(repository: CardRepository, queryClient: QueryClient) {
    this.query = new ReactiveQuery(queryClient, {
      queryKey: cardCollectionQueryKey,
      queryFn: ({ signal }) =>
        this.download.track(signal, (onProgress) =>
          repository.loadCollection({ signal, onProgress }),
        ),
      isExpectedError: isCardCollectionLoadError,
    });

    makeObservable<this, 'searchQuery'>(this, {
      searchQuery: observable,
      cards: computed,
      filteredCards: computed,
      hasLoadedData: computed,
      appliedQuery: computed,
      loadState: computed,
      load: action,
      applyQuery: action,
    });
  }

  get cards(): readonly Card[] {
    return this.query.data ?? EMPTY_CARDS;
  }

  get filteredCards(): readonly Card[] {
    return filterCards(this.cards, this.appliedQuery);
  }

  get hasLoadedData(): boolean {
    return this.query.data !== undefined;
  }

  get appliedQuery(): string {
    return this.searchQuery;
  }

  get loadState(): CollectionLoadState {
    const { query, download } = this;

    if (query.fetchStatus === 'fetching') return { status: 'loading', progress: download.progress };
    if (query.fetchStatus === 'paused') return { status: 'paused', progress: download.progress };
    if (download.isCancelled) return { status: 'cancelled' };
    if (query.status === 'error') return { status: 'error', error: query.error };

    return { status: query.status === 'success' ? 'success' : 'idle' };
  }

  subscribe(): void {
    this.query.subscribe(({ hasNewData }) => {
      if (this.query.fetchStatus !== 'idle') {
        this.download.resetUnlessTracking();
      } else if (hasNewData) {
        this.download.clearCancellation();
      }
    });
  }

  unsubscribe(): void {
    this.query.unsubscribe();
  }

  async load(): Promise<void> {
    this.download.clearCancellation();
    await this.query.fetch();
  }

  cancel(): Promise<void> {
    return this.query.cancel(() => this.download.markCancelled());
  }

  applyQuery(query: string): void {
    this.searchQuery = query;
  }
}
