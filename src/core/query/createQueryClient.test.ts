import { expect, test } from 'vitest';
import { createQueryClient } from './index';

test('keeps cached query data separate for each client', ({ onTestFinished }) => {
  const first = createQueryClient();
  const second = createQueryClient();
  onTestFinished(() => {
    first.clear();
    second.clear();
  });

  const queryKey = ['example'];
  first.setQueryData(queryKey, 'first');
  expect(second.getQueryData(queryKey)).toBeUndefined();

  second.setQueryData(queryKey, 'second');
  expect(first.getQueryData(queryKey)).toBe('first');
  expect(second.getQueryData(queryKey)).toBe('second');
});

test('sets query lifetimes and disables automatic retries and refetches', ({ onTestFinished }) => {
  const client = createQueryClient();
  onTestFinished(() => client.clear());

  expect(client.getDefaultOptions().queries).toMatchObject({
    retry: false,
    staleTime: 300_000,
    gcTime: 600_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
  });
});
