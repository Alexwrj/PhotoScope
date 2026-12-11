import { expect, test } from 'vitest';
import { createHttpClient } from './index';

const BASE_URL = 'https://api.example.test/v1';

test('sets the supplied base URL and a 60-second timeout', () => {
  const client = createHttpClient(BASE_URL);

  expect(client.defaults.baseURL).toBe(BASE_URL);
  expect(client.defaults.timeout).toBe(60_000);
});

test('keeps mutable configuration separate for each HTTP client', () => {
  const first = createHttpClient(BASE_URL);
  const secondBaseURL = 'https://other.example.test';
  const second = createHttpClient(secondBaseURL);

  first.defaults.timeout = 1_000;
  first.defaults.headers.common['X-Test-Header'] = 'first';

  expect(second.defaults.baseURL).toBe(secondBaseURL);
  expect(second.defaults.timeout).toBe(60_000);
  expect(second.defaults.headers.common['X-Test-Header']).toBeUndefined();
});
