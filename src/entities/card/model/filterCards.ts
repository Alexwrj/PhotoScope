import type { Card } from './card.schema';

export function filterCards(cards: readonly Card[], query: string): readonly Card[] {
  const search = query.trim().toLowerCase();
  if (!search) return cards;

  return cards.filter(({ id, localId, name }) =>
    [id, String(localId), name].some((value) => value.toLowerCase().includes(search)),
  );
}
