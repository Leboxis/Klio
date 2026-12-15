// swipeui:selection-core@1.1.1
import type { SelectionOption } from '@/components/swipeui/lib/selection-types';

/**
 * Characters below U+2000 cover Latin, Greek, Cyrillic, Hebrew, Arabic and the other scripts whose
 * accents decompose. Everything above (CJK, kana, Hangul, emoji, symbols) is matched as typed:
 * decomposing Hangul or stripping an emoji's variation selector would change what people see.
 */
const FOLDABLE = 0x2000;

/** Folds one character: lower case without accents, or the character itself outside the folded range. */
function foldChar(char: string) {
  const code = char.codePointAt(0) ?? 0;
  if (code >= FOLDABLE) return char;
  return char.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

/**
 * Lower-cases and removes accents so "é" matches "e" and "Ö" matches "o". CJK, Hangul and emoji
 * are left as they are.
 */
export function foldText(text: string) {
  let folded = '';
  for (const char of text) folded += foldChar(char);
  return folded;
}

/**
 * Folds text and remembers, for each folded character, which original character it came from, so a
 * match in the folded text can be bolded in the original.
 */
function foldWithMap(text: string) {
  let folded = '';
  const origin: number[] = [];
  let offset = 0;
  for (const char of text) {
    const piece = foldChar(char);
    for (let i = 0; i < piece.length; i += 1) origin.push(offset);
    folded += piece;
    offset += char.length;
  }
  origin.push(text.length);
  return { folded, origin };
}

/** Which part of an option a query matched, best first. */
export type MatchRank = 'prefix' | 'word' | 'keyword' | 'substring' | 'description';

const RANK_ORDER: Record<MatchRank, number> = {
  prefix: 0,
  word: 1,
  keyword: 2,
  substring: 3,
  description: 4,
};

/** Where an option matches a folded query, or undefined. */
export function rankOption(
  option: Pick<SelectionOption, 'label' | 'keywords' | 'description'>,
  query: string,
  keys: readonly MatchKey[] = DEFAULT_KEYS,
): MatchRank | undefined {
  const needle = foldText(query.trim());
  if (!needle) return 'prefix';
  const label = foldText(option.label);
  if (keys.includes('label')) {
    if (label.startsWith(needle)) return 'prefix';
    if (wordStart(label, needle)) return 'word';
  }
  if (
    keys.includes('keywords') &&
    option.keywords?.some((word) => foldText(word).startsWith(needle))
  )
    return 'keyword';
  if (keys.includes('label') && label.includes(needle)) return 'substring';
  if (keys.includes('keywords') && option.keywords?.some((word) => foldText(word).includes(needle)))
    return 'keyword';
  if (
    keys.includes('description') &&
    option.description &&
    foldText(option.description).includes(needle)
  )
    return 'description';
  return undefined;
}

/** True when a word in `text` (after a space, hyphen, slash, bracket or dot) starts with `needle`. */
function wordStart(text: string, needle: string) {
  let from = 0;
  for (;;) {
    const at = text.indexOf(needle, from);
    if (at < 0) return false;
    if (at > 0 && /[\s\-/(.,·_]/u.test(text[at - 1] ?? '')) return true;
    from = at + 1;
  }
}

/** The option fields a search looks at. */
export type MatchKey = 'label' | 'keywords' | 'description';

const DEFAULT_KEYS: readonly MatchKey[] = ['label', 'keywords', 'description'];

export type MatchOptionsSettings = {
  /** The fields searched. @default ['label', 'keywords', 'description'] */
  keys?: readonly MatchKey[];
  /** At most this many results. @default unlimited */
  limit?: number;
};

/**
 * Filters and ranks options for a query: label prefix first, then a word start, then a keyword,
 * then anywhere in the label, then the description. Folding ignores case and accents. Options with
 * the same rank keep their order. An empty query returns every option unchanged. Disabled options
 * stay in the results (shown disabled); keyboard and paint helpers skip them.
 */
export function matchOptions<O extends Pick<SelectionOption, 'label' | 'keywords' | 'description'>>(
  query: string,
  options: readonly O[],
  { keys = DEFAULT_KEYS, limit }: MatchOptionsSettings = {},
): O[] {
  if (!foldText(query.trim())) return limit === undefined ? [...options] : options.slice(0, limit);
  const ranked: { option: O; rank: number; index: number }[] = [];
  options.forEach((option, index) => {
    const rank = rankOption(option, query, keys);
    if (rank !== undefined) ranked.push({ option, rank: RANK_ORDER[rank], index });
  });
  ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
  const result = ranked.map((entry) => entry.option);
  return limit === undefined ? result : result.slice(0, limit);
}

/** A run of a label, bolded when it matched the query. */
export type MatchSegment = { text: string; match: boolean };

/**
 * Splits a label into runs around the first match of the query (folded), so the matched letters
 * can be drawn bold. Returns one unmatched run when nothing matches or the query is empty.
 */
export function highlightMatch(label: string, query: string): MatchSegment[] {
  const needle = foldText(query.trim());
  if (!needle) return [{ text: label, match: false }];
  const { folded, origin } = foldWithMap(label);
  const at = folded.indexOf(needle);
  if (at < 0) return [{ text: label, match: false }];
  const start = origin[at] ?? 0;
  const end = origin[at + needle.length] ?? label.length;
  const segments: MatchSegment[] = [];
  if (start > 0) segments.push({ text: label.slice(0, start), match: false });
  segments.push({ text: label.slice(start, end), match: true });
  if (end < label.length) segments.push({ text: label.slice(end), match: false });
  return segments;
}
