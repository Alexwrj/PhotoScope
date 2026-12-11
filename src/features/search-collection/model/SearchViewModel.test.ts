import { autorun } from 'mobx';
import { expect, test, vi } from 'vitest';
import { createSearchHarness } from '../test/createSearchHarness';

test('starts with the applied query and updates filtered cards after exactly 300 ms', ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  const { controller, viewModel, requests, dispose } = createSearchHarness('Pika');
  const observeCards = vi.fn();
  const stop = autorun(() => observeCards(controller.filteredCards.map(({ name }) => name)));
  onTestFinished(() => {
    stop();
    dispose();
    vi.useRealTimers();
  });

  expect(viewModel.value).toBe('Pika');
  expect(viewModel.canClear).toBe(true);
  expect(observeCards.mock.calls).toEqual([[['Pikachu']]]);

  viewModel.setValue(' Bulba ');
  expect(viewModel.value).toBe(' Bulba ');
  vi.advanceTimersByTime(299);
  expect(controller.appliedQuery).toBe('Pika');
  expect(observeCards.mock.calls).toEqual([[['Pikachu']]]);
  vi.advanceTimersByTime(1);
  expect(controller.appliedQuery).toBe(' Bulba ');
  expect(observeCards.mock.calls).toEqual([[['Pikachu']], [['Bulbasaur']]]);
  expect(requests).toHaveLength(0);
});

test('restarts the timer on subsequent input and applies only the final value', ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  const { controller, viewModel, dispose } = createSearchHarness();
  const observeQuery = vi.fn();
  const stop = autorun(() => observeQuery(controller.appliedQuery));
  onTestFinished(() => {
    stop();
    dispose();
    vi.useRealTimers();
  });

  viewModel.setValue('P');
  vi.advanceTimersByTime(200);
  viewModel.setValue('Pi');
  vi.advanceTimersByTime(200);
  viewModel.setValue('Pika');
  vi.advanceTimersByTime(299);
  expect(observeQuery.mock.calls).toEqual([['']]);
  vi.advanceTimersByTime(1);
  vi.advanceTimersByTime(300);
  expect(observeQuery.mock.calls).toEqual([[''], ['Pika']]);
});

test.for(['clear command', 'manual deletion'] as const)(
  '%s cancels pending input and applies an empty query immediately',
  (method, { onTestFinished }) => {
    vi.useFakeTimers();
    const { controller, viewModel, dispose } = createSearchHarness('Pika');
    onTestFinished(() => {
      dispose();
      vi.useRealTimers();
    });

    viewModel.setValue('Bulba');
    vi.advanceTimersByTime(200);
    if (method === 'clear command') {
      const clear = viewModel.clear;
      clear();
    } else {
      viewModel.setValue('');
    }

    expect(viewModel.value).toBe('');
    expect(viewModel.canClear).toBe(false);
    expect(controller.appliedQuery).toBe('');
    expect(controller.filteredCards).toBe(controller.cards);
    vi.advanceTimersByTime(300);
    expect(controller.appliedQuery).toBe('');
  },
);

test('discards pending input on dispose and can be reused after repeated cleanup', ({
  onTestFinished,
}) => {
  vi.useFakeTimers();
  const { controller, viewModel, dispose } = createSearchHarness('Pika');
  onTestFinished(() => {
    dispose();
    vi.useRealTimers();
  });
  const timerCount = vi.getTimerCount();

  viewModel.setValue('pending');
  expect(vi.getTimerCount()).toBe(timerCount + 1);
  viewModel.dispose();
  viewModel.dispose();
  expect(vi.getTimerCount()).toBe(timerCount);
  expect(viewModel.value).toBe('Pika');
  vi.advanceTimersByTime(300);
  expect(controller.appliedQuery).toBe('Pika');

  viewModel.setValue('Bulba');
  vi.advanceTimersByTime(300);
  expect(viewModel.value).toBe('Bulba');
  expect(controller.appliedQuery).toBe('Bulba');
});
