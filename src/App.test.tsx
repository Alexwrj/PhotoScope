// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import App from '@/App';

test('renders the accessible CardScope heading', () => {
  render(<App />);

  expect(screen.getByRole('heading', { level: 1, name: 'CardScope' })).toBeInTheDocument();
});
