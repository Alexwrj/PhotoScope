// @vitest-environment jsdom

import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import App from './App';

test('renders the CardScope explorer with an unloaded collection', () => {
  render(<App />);

  expect(within(screen.getByRole('banner')).getByText('CardScope')).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName('Card explorer');

  const collection = screen.getByRole('region', { name: 'Collection' });
  expect(within(collection).getByRole('heading', { name: 'No cards loaded' })).toBeInTheDocument();
});
