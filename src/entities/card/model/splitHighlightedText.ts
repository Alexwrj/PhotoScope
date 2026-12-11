import { normalizeCardSearchQuery } from './normalizeCardSearchQuery';

export type TextSegment = {
  readonly text: string;
  readonly isMatch: boolean;
};

export function splitHighlightedText(text: string, query: string): readonly TextSegment[] {
  const search = normalizeCardSearchQuery(query);
  // A lone surrogate could otherwise match half of an original character.
  if (!search || /[\uD800-\uDFFF]/u.test(search)) return [{ text, isMatch: false }];

  const lowercase = text.toLowerCase();
  let matchAt = lowercase.indexOf(search);
  if (matchAt === -1 || lowercase.length !== text.length) return [{ text, isMatch: false }];

  const segments: TextSegment[] = [];
  let cursor = 0;
  while (matchAt !== -1) {
    if (matchAt > cursor) {
      segments.push({ text: text.slice(cursor, matchAt), isMatch: false });
    }

    cursor = matchAt + search.length;
    segments.push({ text: text.slice(matchAt, cursor), isMatch: true });
    matchAt = lowercase.indexOf(search, cursor);
  }

  if (cursor < text.length) segments.push({ text: text.slice(cursor), isMatch: false });
  return segments;
}
