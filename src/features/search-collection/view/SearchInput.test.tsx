// @vitest-environment jsdom

import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { SearchInput } from '../index';
import { createSearchHarness } from '../test/createSearchHarness';

test('renders a named native search field and reflects ViewModel updates', ({ onTestFinished }) => {
  vi.useFakeTimers();
  const { controller, viewModel, dispose } = createSearchHarness('Pika');
  onTestFinished(() => {
    dispose();
    vi.useRealTimers();
  });
  render(<SearchInput viewModel={viewModel} />);

  const input = screen.getByRole('searchbox', { name: 'Search cards' });
  expect(input).toBeInstanceOf(HTMLInputElement);
  expect(input).toHaveAttribute('type', 'search');
  expect(input).toHaveAttribute('placeholder', 'Search cards by name or ID…');
  expect(input).toHaveValue('Pika');

  act(() => viewModel.setValue('Bulba'));
  expect(input).toHaveValue('Bulba');
  expect(controller.appliedQuery).toBe('Pika');
  const clear = screen.getByRole('button', { name: 'Clear search' });
  expect(clear).toBeInstanceOf(HTMLButtonElement);
  expect(clear).toHaveAttribute('type', 'button');
  expect(clear).toBeEnabled();
});

test('reflects typing immediately and applies the search after the debounce', ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  const { controller, viewModel, requests, dispose } = createSearchHarness();
  onTestFinished(() => {
    dispose();
    vi.useRealTimers();
  });
  render(<SearchInput viewModel={viewModel} />);

  const input = screen.getByRole('searchbox', { name: 'Search cards' });
  expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  fireEvent.change(input, { target: { value: 'Pika' } });
  expect(input).toHaveValue('Pika');
  expect(viewModel.value).toBe('Pika');
  act(() => vi.advanceTimersByTime(299));
  expect(controller.appliedQuery).toBe('');
  act(() => vi.advanceTimersByTime(1));
  expect(controller.appliedQuery).toBe('Pika');
  expect(controller.filteredCards.map(({ name }) => name)).toEqual(['Pikachu']);
  expect(requests).toHaveLength(0);
});

test('clears a search by keyboard and returns focus to the input', async ({ onTestFinished }) => {
  const { controller, viewModel, dispose } = createSearchHarness('Pika');
  onTestFinished(dispose);
  const user = userEvent.setup();
  render(<SearchInput viewModel={viewModel} />);

  const input = screen.getByRole('searchbox', { name: 'Search cards' });
  await user.type(input, ' pending');
  await user.tab();
  expect(screen.getByRole('button', { name: 'Clear search' })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(input).toHaveValue('');
  expect(input).toHaveFocus();
  expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument();
  expect(controller.appliedQuery).toBe('');
});

test('removes the applied filter immediately when the user deletes the whole input', ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  const { controller, viewModel, dispose } = createSearchHarness('Pika');
  onTestFinished(() => {
    dispose();
    vi.useRealTimers();
  });
  render(<SearchInput viewModel={viewModel} />);

  const input = screen.getByRole('searchbox', { name: 'Search cards' });
  fireEvent.change(input, { target: { value: 'Pika pending' } });
  fireEvent.change(input, { target: { value: '' } });
  expect(input).toHaveValue('');
  expect(controller.appliedQuery).toBe('');
  expect(controller.filteredCards).toBe(controller.cards);
  act(() => vi.advanceTimersByTime(300));
  expect(controller.appliedQuery).toBe('');
});
