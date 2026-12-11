import axios from 'axios';
import { createQueryClient } from '@/core/query';
import { CardCollectionController, CardRepository, cardCollectionQueryKey } from '@/entities/card';
import { SearchViewModel } from '../model/SearchViewModel';

const cards = [
  { id: 'base-001', localId: '001', name: 'Bulbasaur' },
  { id: 'base-025', localId: '025', name: 'Pikachu' },
];

export function createSearchHarness(appliedQuery = '') {
  const queryClient = createQueryClient();
  const requests: string[] = [];
  const repository = new CardRepository(
    axios.create({
      adapter: (config) => {
        requests.push(config.url ?? '');
        return Promise.reject(new Error('Local search must never request the collection'));
      },
    }),
  );
  const controller = new CardCollectionController(repository, queryClient);
  controller.applyQuery(appliedQuery);
  controller.subscribe();
  queryClient.setQueryData(cardCollectionQueryKey, cards);

  const viewModel = new SearchViewModel(controller);

  return {
    controller,
    viewModel,
    requests,
    dispose() {
      viewModel.dispose();
      controller.unsubscribe();
      queryClient.clear();
    },
  };
}
