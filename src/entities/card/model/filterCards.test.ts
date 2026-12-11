import { expect, test } from 'vitest';
import type { Card } from './card.schema';
import { filterCards } from './filterCards';

const first: Card = { id: 'base-001', localId: '001', name: 'Bulbasaur (Promo)' };
const second: Card = { id: 'other-2', localId: 27, name: 'Pikachu' };
const third: Card = { id: 'base-003', localId: '003', name: 'Bulbasaur' };
const cards = Object.freeze([first, second, third]);

test('returns the original collection for an empty or whitespace-only query', () => {
  expect(filterCards(cards, '')).toBe(cards);
  expect(filterCards(cards, ' \t ')).toBe(cards);
});

test('matches IDs, names and numeric or zero-padded local IDs without changing order', () => {
  expect(filterCards(cards, ' BASE- ')).toEqual([first, third]);
  expect(filterCards(cards, 'BuLbAsAuR')).toEqual([first, third]);
  expect(filterCards([{ ...first, id: 'promo' }], '001')).toEqual([{ ...first, id: 'promo' }]);
  expect(filterCards(cards, '27')).toEqual([second]);
  expect(cards).toEqual([first, second, third]);
});

test('treats special characters literally and returns an empty result for no match', () => {
  expect(filterCards(cards, '(promo)')).toEqual([first]);
  expect(filterCards(cards, '[')).toEqual([]);
  expect(filterCards(cards, '.*')).toEqual([]);
});
