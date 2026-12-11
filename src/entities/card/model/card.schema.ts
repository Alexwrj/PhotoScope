import { z } from 'zod';

const nonBlankString = z.string().regex(/\S/, 'Expected a non-blank string');

export const cardSchema = z
  .object({
    id: nonBlankString,
    localId: z.union([nonBlankString, z.number()]),
    name: nonBlankString,
    image: z.url({ protocol: /^https?$/ }).nullish(),
  })
  .transform(({ image, ...card }) => {
    const url = image ? new URL(image) : undefined;
    if (url) url.pathname = `${url.pathname.replace(/\/+$/, '')}/low.webp`;

    return { ...card, ...(url && { thumbnailUrl: url.href }) };
  })
  .readonly();

export type Card = z.infer<typeof cardSchema>;

export const cardCollectionSchema = z
  .array(cardSchema)
  .superRefine((cards, context) => {
    const seenIds = new Set<string>();

    cards.forEach((card, index) => {
      if (seenIds.has(card.id)) {
        context.addIssue({
          code: 'custom',
          path: [index, 'id'],
          message: 'Duplicate card identifier',
        });
      }

      seenIds.add(card.id);
    });
  })
  .readonly();
