// @vitest-environment jsdom

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { AxiosError } from 'axios';
import { StrictMode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { cardCollectionQueryKey } from '@/entities/card';
import { collection, createCardExplorerHarness } from '@/test/createCardExplorerHarness';
import App from './App';

beforeEach(({ onTestFinished }) => {
  const height = vi.spyOn(HTMLDivElement.prototype, 'clientHeight', 'get').mockReturnValue(320);
  onTestFinished(() => {
    height.mockRestore();
  });
});

test('opens the explorer, loads cards automatically and searches the cached collection', async ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  const harness = createCardExplorerHarness();
  const view = render(<App app={{ cardExplorer: harness.model }} />);
  onTestFinished(() => {
    view.unmount();
    harness.dispose();
    vi.useRealTimers();
  });

  expect(within(screen.getByRole('banner')).getByText('CardScope')).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName('Card explorer');

  const panel = within(screen.getByRole('region', { name: 'Collection' }));
  expect(panel.getByRole('status')).toHaveTextContent('Downloading collection…');
  expect(panel.queryByRole('searchbox')).not.toBeInTheDocument();
  expect(panel.queryByText('No matching cards.')).not.toBeInTheDocument();
  expect(harness.requests).toHaveLength(1);

  const request = harness.requestAt(0);
  act(() => request.progress(128, 256));
  expect(panel.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  expect(panel.getByText('128 B / 256 B')).toBeInTheDocument();

  await act(async () => request.respond(collection));
  expect(panel.getByText('2 cards loaded.')).toBeInTheDocument();
  expect(panel.getByText('Showing 2 of 2 cards.')).toBeInTheDocument();

  const search = panel.getByRole('searchbox', { name: 'Search cards' });
  fireEvent.change(search, { target: { value: 'pika' } });
  act(() => vi.advanceTimersByTime(299));
  expect(panel.getByRole('row', { name: /Bulbasaur/ })).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(1));
  expect(panel.queryByRole('row', { name: /Bulbasaur/ })).not.toBeInTheDocument();
  expect(panel.getByRole('table').querySelector('mark')).toHaveTextContent(/^Pika$/);
  expect(panel.getByText('Showing 1 of 2 cards.')).toBeInTheDocument();

  fireEvent.click(panel.getByRole('button', { name: 'Clear search' }));
  expect(panel.getByText('Showing 2 of 2 cards.')).toBeInTheDocument();
  expect(panel.getByRole('table').querySelector('mark')).toBeNull();
  expect(harness.requests).toHaveLength(1);

  const { controller } = harness.model;
  await act(async () => {
    await harness.queryClient.invalidateQueries({ queryKey: cardCollectionQueryKey });
    const loading = controller.load();
    harness.requestAt(1).reject(new AxiosError('Network unavailable'));
    await loading;
  });
  expect(panel.getByText('Couldn’t load the collection. Try again.')).toBeInTheDocument();
  expect(panel.getByRole('searchbox')).toBeVisible();
  expect(panel.getByText('Showing 2 of 2 cards.')).toBeInTheDocument();
  expect(harness.reportedErrors).toHaveLength(0);
});

test('recovers from initial cancellation and a failed retry through the download panel', async ({
  onTestFinished,
}) => {
  const harness = createCardExplorerHarness();
  const view = render(<App app={{ cardExplorer: harness.model }} />);
  onTestFinished(() => {
    view.unmount();
    harness.dispose();
  });

  const first = harness.requestAt(0);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })));
  expect(first.signal?.aborted).toBe(true);
  expect(screen.getByRole('status')).toHaveTextContent('Download cancelled.');
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await act(async () => harness.requestAt(1).reject(new AxiosError('Network unavailable')));
  expect(screen.getByRole('status')).toHaveTextContent('Couldn’t load the collection. Try again.');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await act(async () => harness.requestAt(2).respond(collection));
  expect(screen.getByRole('table', { name: 'Card collection' })).toBeInTheDocument();
  expect(screen.getByRole('searchbox', { name: 'Search cards' })).toBeInTheDocument();
  expect(harness.reportedErrors).toHaveLength(0);
});

test('restarts an aborted request under StrictMode and ignores progress from the first activation', async ({
  onTestFinished,
}) => {
  const harness = createCardExplorerHarness();
  const view = render(
    <StrictMode>
      <App app={{ cardExplorer: harness.model }} />
    </StrictMode>,
  );
  onTestFinished(() => {
    view.unmount();
    harness.dispose();
  });

  const first = harness.requestAt(0);
  const active = harness.requestAt(1);
  expect(harness.requests).toHaveLength(2);
  expect(first.signal?.aborted).toBe(true);
  expect(active.signal?.aborted).toBe(false);

  act(() => {
    active.progress(128, 256);
    first.progress(256, 256);
  });
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  await act(async () => active.respond(collection));
  expect(screen.getByText('2 cards loaded.')).toBeInTheDocument();

  view.unmount();
  const query = harness.queryClient.getQueryCache().find({ queryKey: cardCollectionQueryKey });
  expect(query?.getObserversCount()).toBe(0);
  expect(harness.queryClient.getQueryData(cardCollectionQueryKey)).toEqual(collection);
  expect(harness.reportedErrors).toHaveLength(0);
});
