// @vitest-environment jsdom

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import axios, { AxiosError, CanceledError, type AxiosResponse } from 'axios';
import { beforeEach, expect, test, vi } from 'vitest';
import { createQueryClient } from '@/core/query';
import {
  CardCollectionController,
  CardRepository,
  cardCollectionQueryKey,
  type Card,
} from '@/entities/card';
import { CardTable } from '../index';

const pikachu: Card = {
  id: 'base-025',
  localId: 25,
  name: 'Pikachu 025',
  thumbnailUrl: 'https://assets.example.test/base/025/low.webp',
};
const bulbasaur: Card = { id: 'base-001', localId: '001', name: 'Bulbasaur' };

function createTableHarness(initialCards?: readonly Card[]) {
  const queryClient = createQueryClient();
  const requests: { fail(error: Error): void }[] = [];
  const repository = new CardRepository(
    axios.create({
      adapter: ({ signal }) =>
        new Promise<AxiosResponse<unknown>>((_, reject) => {
          const abort = () => reject(new CanceledError());
          signal?.addEventListener?.('abort', abort, { once: true });
          requests.push({
            fail(error) {
              signal?.removeEventListener?.('abort', abort);
              reject(error);
            },
          });
        }),
    }),
  );
  const controller = new CardCollectionController(repository, queryClient);
  controller.subscribe();

  function setCards(cards: readonly Card[], updatedAt = Date.now()) {
    queryClient.setQueryData(cardCollectionQueryKey, cards, { updatedAt });
  }
  if (initialCards) setCards(initialCards);

  return {
    controller,
    setCards,
    failRequest(index: number, error: Error) {
      const request = requests[index];
      if (!request) throw new Error(`Request ${index} has not started`);
      request.fail(error);
    },
    dispose() {
      controller.unsubscribe();
      queryClient.clear();
    },
  };
}

beforeEach(({ onTestFinished }) => {
  const height = vi.spyOn(HTMLDivElement.prototype, 'clientHeight', 'get').mockReturnValue(320);
  onTestFinished(() => {
    height.mockRestore();
  });
});

test('renders a named table with all four columns and shows the full result count', ({
  onTestFinished,
}) => {
  const cards = [
    pikachu,
    ...Array.from({ length: 1_000 }, (_, index) => ({
      id: `other-${index}`,
      localId: index,
      name: `Card ${index}`,
    })),
  ];
  const harness = createTableHarness(cards);
  onTestFinished(harness.dispose);
  render(<CardTable controller={harness.controller} />);

  const table = screen.getByRole('table', { name: 'Card collection' });
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual(['Card', 'Name', 'ID', 'Local ID']);
  expect(table).toHaveAttribute('aria-rowcount', '1002');
  expect(screen.getByRole('status')).toHaveTextContent('Showing 1,001 of 1,001 cards.');
  const row = within(table).getByRole('row', { name: /Pikachu/ });
  expect(row).toHaveAttribute('aria-rowindex', '2');
  expect(
    within(row)
      .getAllByRole('cell')
      .map((cell) => cell.textContent),
  ).toEqual(['', 'Pikachu 025', 'base-025', '25']);
  expect(within(table).getAllByRole('row').length).toBeLessThan(cards.length);
  expect(table.querySelector('mark')).toBeNull();
  expect(screen.getByRole('region', { name: 'Card table scroll area' })).toHaveAttribute(
    'tabindex',
    '0',
  );
});

test('updates the visible results and highlights the applied query in all searchable columns', ({
  onTestFinished,
}) => {
  const harness = createTableHarness([pikachu, bulbasaur]);
  onTestFinished(harness.dispose);
  render(<CardTable controller={harness.controller} />);

  act(() => harness.controller.applyQuery('25'));
  expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 2 cards.');
  expect(screen.queryByText('Bulbasaur')).not.toBeInTheDocument();
  const row = screen.getByRole('row', { name: /Pikachu/ });
  expect(
    within(row)
      .getAllByRole('cell')
      .map((cell) => cell.querySelector('mark')?.textContent),
  ).toEqual([undefined, '25', '25', '25']);

  act(() => harness.controller.applyQuery('absent'));
  expect(screen.getByText('No matching cards.')).toBeInTheDocument();
  expect(screen.getByText('Try a different search query.')).toBeInTheDocument();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();

  act(() => harness.controller.applyQuery(''));
  expect(screen.getByRole('status')).toHaveTextContent('Showing 2 of 2 cards.');
  expect(screen.getByText('Bulbasaur')).toBeInTheDocument();
  expect(screen.getByRole('table').querySelector('mark')).toBeNull();
});

test('distinguishes an unloaded collection from a successfully loaded empty collection', ({
  onTestFinished,
}) => {
  const harness = createTableHarness();
  onTestFinished(harness.dispose);
  render(<CardTable controller={harness.controller} />);

  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(screen.queryByText('No cards available.')).not.toBeInTheDocument();
  expect(screen.queryByText('No matching cards.')).not.toBeInTheDocument();

  act(() => harness.setCards([]));
  expect(screen.getByText('No cards available.')).toBeInTheDocument();
  expect(screen.queryByText('No matching cards.')).not.toBeInTheDocument();
});

test('refreshes highlights when an applied query keeps the same cards, without remounting rows', ({
  onTestFinished,
}) => {
  const { controller, dispose } = createTableHarness([pikachu, bulbasaur]);
  onTestFinished(dispose);
  render(<CardTable controller={controller} />);

  const originalCards = controller.filteredCards;
  act(() => controller.applyQuery('  '));
  expect(controller.filteredCards).toBe(originalCards);
  expect(screen.getByRole('table').querySelector('mark')).toBeNull();

  act(() => controller.applyQuery('pika'));
  const row = screen.getByRole('row', { name: /Pika/ });
  expect(row.querySelector('mark')).toHaveTextContent(/^Pika$/);
  act(() => controller.applyQuery('pikachu'));
  expect(screen.getByRole('row', { name: /Pikachu/ })).toBe(row);
  expect(row.querySelector('mark')).toHaveTextContent(/^Pikachu$/);
  expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 2 cards.');
});

test('keeps cached cards visible while refreshing, after failure and after cancellation', async ({
  onTestFinished,
}) => {
  const harness = createTableHarness();
  const { controller } = harness;
  onTestFinished(harness.dispose);
  harness.setCards([pikachu], 1);
  const refresh = controller.load();
  render(<CardTable controller={controller} />);
  expect(controller.loadState.status).toBe('loading');
  expect(screen.getByText(pikachu.name)).toBeInTheDocument();

  await act(async () => {
    harness.failRequest(0, new AxiosError('Refresh failed'));
    await refresh;
  });
  expect(controller.loadState.status).toBe('error');
  expect(screen.getByText(pikachu.name)).toBeInTheDocument();

  await act(async () => {
    const retry = controller.load();
    await controller.cancel();
    await retry;
  });
  expect(controller.loadState.status).toBe('cancelled');
  expect(screen.getByText(pikachu.name)).toBeInTheDocument();
});

test('shows a fixed-size thumbnail when available and a placeholder when no image is provided', ({
  onTestFinished,
}) => {
  const harness = createTableHarness([pikachu, bulbasaur]);
  onTestFinished(harness.dispose);
  render(<CardTable controller={harness.controller} />);

  const withImage = screen.getByRole('row', { name: /Pikachu/ });
  const thumbnail = within(withImage).getByAltText('');
  expect(thumbnail).toHaveAttribute('src', pikachu.thumbnailUrl);
  expect(thumbnail).toHaveAttribute('width', '32');
  expect(thumbnail).toHaveAttribute('height', '44');
  const withoutImage = screen.getByRole('row', { name: /Bulbasaur/ });
  expect(within(withoutImage).queryByAltText('')).not.toBeInTheDocument();
  expect(withoutImage.querySelector('svg')).toBeInTheDocument();
});

test('shows a placeholder after an image fails and tries a changed URL for the same card', ({
  onTestFinished,
}) => {
  const harness = createTableHarness([pikachu]);
  onTestFinished(harness.dispose);
  render(<CardTable controller={harness.controller} />);

  fireEvent.error(screen.getByAltText(''));
  expect(screen.queryByAltText('')).not.toBeInTheDocument();
  expect(screen.getByRole('row', { name: /Pikachu/ }).querySelector('svg')).toBeInTheDocument();

  const thumbnailUrl = 'https://assets.example.test/new/025/low.webp';
  act(() => harness.setCards([{ ...pikachu, thumbnailUrl }]));
  expect(screen.getByAltText('')).toHaveAttribute('src', thumbnailUrl);
});
