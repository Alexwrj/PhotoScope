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
  private readonly collectionQuery: ReactiveQuery<readonly Card[]>;

  private searchQuery = '';

  constructor(repository: CardRepository, queryClient: QueryClient) {
    this.collectionQuery = new ReactiveQuery(queryClient, {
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
    return this.collectionQuery.data ?? EMPTY_CARDS;
  }

  get filteredCards(): readonly Card[] {
    return filterCards(this.cards, this.appliedQuery);
  }

  get hasLoadedData(): boolean {
    return this.collectionQuery.data !== undefined;
  }

  get appliedQuery(): string {
    return this.searchQuery;
  }

  get loadState(): CollectionLoadState {
    const { collectionQuery, download } = this;

    if (collectionQuery.fetchStatus === 'fetching') {
      return { status: 'loading', progress: download.progress };
    }
    if (collectionQuery.fetchStatus === 'paused') {
      return { status: 'paused', progress: download.progress };
    }
    if (download.isCancelled) return { status: 'cancelled' };
    if (collectionQuery.status === 'error')
      return { status: 'error', error: collectionQuery.error };

    return { status: collectionQuery.status === 'success' ? 'success' : 'idle' };
  }

  subscribe(): void {
    this.collectionQuery.subscribe(({ hasNewData }) => {
      if (this.collectionQuery.fetchStatus !== 'idle') {
        this.download.resetIfInactive();
      } else if (hasNewData) {
        this.download.clearCancellation();
      }
    });
  }

  unsubscribe(): void {
    this.collectionQuery.unsubscribe();
  }

  async load(): Promise<void> {
    this.download.clearCancellation();
    await this.collectionQuery.fetch();
  }

  cancel(): Promise<void> {
    return this.collectionQuery.cancel(() => this.download.markCancelled());
  }

  applyQuery(query: string): void {
    this.searchQuery = query;
  }
}
