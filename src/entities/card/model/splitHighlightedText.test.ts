import { expect, test } from 'vitest';
import { splitHighlightedText } from '../index';

test.each(['missing', '', ' \t ', '.*'])(
  'leaves text intact for query %j without a match',
  (query) => {
    expect(splitHighlightedText('A (Promo) Card', query)).toEqual([
      { text: 'A (Promo) Card', isMatch: false },
    ]);
  },
);

test('highlights a literal query with punctuation and ignores external whitespace and case', () => {
  expect(splitHighlightedText('A [Promo].* Card', ' \t[PROMO].* ')).toEqual([
    { text: 'A ', isMatch: false },
    { text: '[Promo].*', isMatch: true },
    { text: ' Card', isMatch: false },
  ]);
});

test('highlights adjacent and separated matches at both ends of a string', () => {
  const text = 'PiPI, pi';
  const segments = splitHighlightedText(text, 'pi');
  expect(segments).toEqual([
    { text: 'Pi', isMatch: true },
    { text: 'PI', isMatch: true },
    { text: ', ', isMatch: false },
    { text: 'pi', isMatch: true },
  ]);
  expect(segments.map(({ text }) => text).join('')).toBe(text);
  expect(splitHighlightedText('aaaaa', 'aa')).toEqual([
    { text: 'aa', isMatch: true },
    { text: 'aa', isMatch: true },
    { text: 'a', isMatch: false },
  ]);
});

test('preserves the unhighlighted text when lowercasing changes its length', () => {
  const text = 'İstanbul İST 😀';
  expect(splitHighlightedText(text, 'st')).toEqual([{ text, isMatch: false }]);
});

test('matches context-dependent lowercase sigma in the same form as filtering', () => {
  expect(splitHighlightedText('ΟΣ ΟΣΑ', 'ς')).toEqual([
    { text: 'Ο', isMatch: false },
    { text: 'Σ', isMatch: true },
    { text: ' ΟΣΑ', isMatch: false },
  ]);
  expect(splitHighlightedText('ΟΣ ΟΣΑ', 'Σ')).toEqual([
    { text: 'ΟΣ Ο', isMatch: false },
    { text: 'Σ', isMatch: true },
    { text: 'Α', isMatch: false },
  ]);
});

test('does not split supplementary-plane characters on a lone surrogate query', () => {
  expect(splitHighlightedText('A😀B', '\ude00')).toEqual([{ text: 'A😀B', isMatch: false }]);
  expect(splitHighlightedText('𐐀!', '𐐨')).toEqual([
    { text: '𐐀', isMatch: true },
    { text: '!', isMatch: false },
  ]);
});
