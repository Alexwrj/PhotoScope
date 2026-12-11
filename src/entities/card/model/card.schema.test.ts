import { expect, test } from 'vitest';
import { cardCollectionSchema, cardSchema } from './card.schema';

const cardWithoutImage = { id: '30th-001', localId: '001', name: 'Exeggcute' };
const card = { ...cardWithoutImage, image: 'https://assets.tcgdex.net/en/me/30th/001' };
const cardWithThumbnail = { ...cardWithoutImage, thumbnailUrl: `${card.image}/low.webp` };

test.each(['', '/', '//'])(
  'builds the thumbnail URL for an asset with trailing suffix %j and preserves zeroes in its local ID',
  (suffix) => {
    expect(cardSchema.parse({ ...card, image: `${card.image}${suffix}` })).toEqual(
      cardWithThumbnail,
    );
  },
);

test('only appends the image variant to the URL path', () => {
  expect(cardSchema.parse({ ...card, image: `${card.image}/?version=1` })).toEqual({
    ...cardWithThumbnail,
    thumbnailUrl: `${cardWithThumbnail.thumbnailUrl}?version=1`,
  });
});

test('accepts a numeric local ID', () => {
  const numericCard = { ...card, localId: 1 };

  expect(cardSchema.parse(numericCard)).toEqual({ ...cardWithThumbnail, localId: 1 });
});

test('accepts a missing image or an explicit null', () => {
  expect(cardSchema.parse(cardWithoutImage)).toEqual(cardWithoutImage);
  expect(cardSchema.parse({ ...cardWithoutImage, image: null })).toEqual(cardWithoutImage);
});

test.each(['id', 'localId', 'name'])('rejects a blank or missing %s', (field) => {
  expect(cardSchema.safeParse({ ...card, [field]: ' ' }).success).toBe(false);
  expect(cardSchema.safeParse({ ...card, [field]: undefined }).success).toBe(false);
});

test('rejects image values that are not absolute HTTP(S) URLs', () => {
  expect(cardSchema.safeParse({ ...card, image: '/assets/001' }).success).toBe(false);
  expect(cardSchema.safeParse({ ...card, image: 'ftp://example.test/001' }).success).toBe(false);
});

test('rejects a collection payload that is not an array', () => {
  expect(cardCollectionSchema.safeParse({ cards: [card] }).success).toBe(false);
});

test('rejects the entire collection when a record is malformed', () => {
  const malformedCard = { id: '30th-002', localId: '002', name: 123 };

  expect(cardCollectionSchema.safeParse([card, malformedCard]).success).toBe(false);
});

test('rejects duplicate card IDs at the duplicate record', () => {
  const duplicate = { ...cardWithoutImage, name: 'Duplicate' };

  expect(cardCollectionSchema.safeParse([card, duplicate])).toMatchObject({
    success: false,
    error: { issues: [{ code: 'custom', path: [1, 'id'] }] },
  });
});
