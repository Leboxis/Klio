// swipeui:text-segments@1.0.0
/** Preserve shaping, grapheme clusters and bidi controls instead of animating incomplete glyph fragments. */
export function requiresWholeText(text: string, rtl = false): boolean {
  return rtl || /[^\u0020-\u02ff\u2000-\u200c\u2010-\u2027\u202f-\u206f\u20a0-\u20cf]/u.test(text);
}
/** Latin text can use stable character/word slots; other scripts retain one shaped run. */
export function segmentMotionText(
  text: string,
  by: 'character' | 'word' = 'character',
  rtl = false,
): string[] {
  if (requiresWholeText(text, rtl)) return [text];
  return by === 'word' ? text.split(/(\s+)/).filter(Boolean) : Array.from(text);
}
