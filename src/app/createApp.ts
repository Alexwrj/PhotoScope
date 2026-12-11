import { createHttpClient } from '@/core/http';
import { createQueryClient } from '@/core/query';
import { CardRepository } from '@/entities/card';
import type { ErrorReporter } from '@/features/download-collection';
import { CardExplorerModel } from '@/pages/card-explorer';

const TCGDEX_BASE_URL = 'https://api.tcgdex.net';

export function createApp() {
  const httpClient = createHttpClient(TCGDEX_BASE_URL);
  const queryClient = createQueryClient();
  const repository = new CardRepository(httpClient);

  const reportError: ErrorReporter = (error) => {
    console.error('CardScope: Unexpected card explorer error.', error);
  };

  return { cardExplorer: new CardExplorerModel(repository, queryClient, reportError) };
}
