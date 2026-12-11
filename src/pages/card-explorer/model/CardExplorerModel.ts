import type { QueryClient } from '@tanstack/query-core';
import { CardCollectionController, type CardRepository } from '@/entities/card';
import { DownloadViewModel, type ErrorReporter } from '@/features/download-collection';
import { SearchViewModel } from '@/features/search-collection';

export class CardExplorerModel {
  readonly controller: CardCollectionController;
  readonly downloadViewModel: DownloadViewModel;
  readonly searchViewModel: SearchViewModel;

  constructor(
    repository: CardRepository,
    private readonly queryClient: QueryClient,
    private readonly reportError: ErrorReporter,
  ) {
    this.controller = new CardCollectionController(repository, queryClient);
    this.downloadViewModel = new DownloadViewModel(this.controller, reportError);
    this.searchViewModel = new SearchViewModel(this.controller);
  }

  mount(): void {
    this.queryClient.mount();
    this.controller.subscribe();
    void this.controller.load().catch(this.reportError);
  }

  unmount(): void {
    this.searchViewModel.dispose();
    this.controller.unsubscribe();
    this.queryClient.unmount();
  }
}
