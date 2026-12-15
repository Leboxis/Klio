// swipeui:animated-counter@1.1.2
/** Serializable number-format data: Intl stays on JS, never inside a UI worklet. */
export type CounterNumberStyle = 'decimal' | 'compact' | 'percent' | 'currency';
export type CounterFormat = {
  /** Numeric multiplier resolved from Intl. Missing preserves pre-1.1 decimal data. */
  scale?: number;
  precision: number;
  decimal: string;
  group: string;
  primary: number;
  secondary: number;
  minimumGroup: number;
  digits: string[];
  positivePrefix: string;
  positiveSuffix: string;
  negativePrefix: string;
  negativeSuffix: string;
};
type NumberPart = { type: string; value: string };

/**
 * `formatToParts` where the engine has it. Hermes on iOS doesn't, so there the parts are rebuilt
 * from `format()`: the locale's own digits are integers or fractions, anything between digit runs
 * is a group or decimal separator, and whatever sits around them is a sign or affix.
 */
function partsOf(formatter: Intl.NumberFormat, value: number, digits: string[]): NumberPart[] {
  if (typeof formatter.formatToParts === 'function') return formatter.formatToParts(value);
  const fractionDigits = formatter.resolvedOptions().maximumFractionDigits ?? 0;
  const chars = Array.from(formatter.format(value));
  const isDigit = (character: string) => digits.includes(character);
  const first = chars.findIndex(isDigit);
  if (first < 0) return [{ type: 'literal', value: chars.join('') }];
  let last = first;
  chars.forEach((character, index) => {
    if (isDigit(character)) last = index;
  });
  const parts: NumberPart[] = [];
  if (first > 0) parts.push({ type: 'literal', value: chars.slice(0, first).join('') });
  // Runs of digits and of separators, in order.
  const runs: { digits: boolean; value: string }[] = [];
  for (const character of chars.slice(first, last + 1)) {
    const digit = isDigit(character);
    const run = runs[runs.length - 1];
    if (run && run.digits === digit) run.value += character;
    else runs.push({ digits: digit, value: character });
  }
  // With fraction digits, the last separator is the decimal and the last digit run the fraction.
  const decimalAt = fractionDigits > 0 && runs.length >= 3 ? runs.length - 2 : -1;
  runs.forEach((run, index) => {
    if (index === decimalAt) parts.push({ type: 'decimal', value: run.value });
    else if (run.digits)
      parts.push({
        type: decimalAt >= 0 && index > decimalAt ? 'fraction' : 'integer',
        value: run.value,
      });
    else parts.push({ type: 'group', value: run.value });
  });
  if (last < chars.length - 1)
    parts.push({ type: 'literal', value: chars.slice(last + 1).join('') });
  return parts;
}

/**
 * Resolve locale grouping, digits and bidi/sign affixes once on JS. Existing three-argument calls
 * remain decimal. For compact format, options.target selects the locale unit for this transition;
 * resolve it again when the target changes. Currency format requires options.currency.
 */
export function createCounterFormat(
  locale?: string,
  precision = 0,
  useGrouping = true,
  options: { format?: CounterNumberStyle; currency?: string; target?: number } = {},
): CounterFormat {
  if (!Number.isInteger(precision) || precision < 0 || precision > 6)
    throw new RangeError('Counter precision must be from 0 to 6.');
  const style = options.format ?? 'decimal';
  if (style === 'currency' && !options.currency)
    throw new RangeError('AnimatedCounter currency is required for currency format.');
  const formatter = new Intl.NumberFormat(locale, {
    style: style === 'compact' ? 'decimal' : style,
    notation: style === 'compact' ? 'compact' : 'standard',
    ...(style === 'currency' ? { currency: options.currency } : {}),
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
    useGrouping: useGrouping ? undefined : false,
  });
  const digits = Array.from({ length: 10 }, (_, i) =>
    new Intl.NumberFormat(locale, { useGrouping: false }).format(i),
  );
  const groupingFormatter =
    style === 'compact'
      ? new Intl.NumberFormat(locale, {
          minimumFractionDigits: precision,
          maximumFractionDigits: precision,
          useGrouping: useGrouping ? undefined : false,
        })
      : formatter;
  const sample = partsOf(groupingFormatter, 123456789, digits);
  const groups = sample
    .filter((part) => part.type === 'integer')
    .map((part) => Array.from(part.value).length)
    .reverse();
  const affixes = (number: number) => {
    const parts = partsOf(formatter, number, digits);
    const first = parts.findIndex((part) => part.type === 'integer');
    let last = first;
    parts.forEach((part, i) => {
      if (part.type === 'integer' || part.type === 'fraction') last = i;
    });
    return [
      parts
        .slice(0, first)
        .map((part) => part.value)
        .join(''),
      parts
        .slice(last + 1)
        .map((part) => part.value)
        .join(''),
    ];
  };
  const exemplar = style === 'compact' ? Math.abs(options.target ?? 0) || 1 : 1;
  const positive = affixes(exemplar);
  const negative = affixes(-exemplar);
  let scale = style === 'percent' ? 100 : 1;
  if (style === 'compact') {
    const numeric = partsOf(formatter, exemplar, digits).filter(
      (part) => part.type === 'integer' || part.type === 'fraction' || part.type === 'decimal',
    );
    let ascii = '';
    for (const part of numeric) {
      if (part.type === 'decimal') ascii += '.';
      else
        for (const character of Array.from(part.value)) ascii += String(digits.indexOf(character));
    }
    const amount = Number(ascii);
    if (amount > 0) scale = 1 / 10 ** Math.round(Math.log10(exemplar / amount));
  }
  const tenths = new Intl.NumberFormat(locale, { minimumFractionDigits: 1 });
  return {
    scale,
    precision,
    decimal: partsOf(tenths, 1.1, digits).find((part) => part.type === 'decimal')?.value ?? '.',
    group: sample.find((part) => part.type === 'group')?.value ?? '',
    primary: groups[0] ?? 3,
    secondary: groups[1] ?? groups[0] ?? 3,
    minimumGroup: partsOf(formatter, 1000, digits).some((part) => part.type === 'group') ? 4 : 5,
    digits,
    positivePrefix: positive[0] ?? '',
    positiveSuffix: positive[1] ?? '',
    negativePrefix: negative[0] ?? '-',
    negativeSuffix: negative[1] ?? '',
  };
}
/** Round the number's shortest decimal representation without scaling a large integer into an unsafe Number. */
function fixedDecimal(value: number, precision: number): string {
  'worklet';
  const [mantissa = '0', exponentText] = String(Math.abs(value)).split('e');
  const exponent = Number(exponentText ?? 0);
  const [whole = '0', fractional = ''] = mantissa.split('.');
  const digits = whole + fractional;
  const point = whole.length + exponent;
  const expandedWhole =
    point <= 0
      ? '0'
      : point >= digits.length
        ? digits + '0'.repeat(point - digits.length)
        : digits.slice(0, point);
  const expandedFraction =
    point <= 0 ? '0'.repeat(-point) + digits : point >= digits.length ? '' : digits.slice(point);
  let rounded = expandedWhole + expandedFraction.slice(0, precision).padEnd(precision, '0');
  if (Number(expandedFraction[precision] ?? '0') >= 5) {
    let carry = 1;
    let output = '';
    for (let i = rounded.length - 1; i >= 0; i--) {
      const next = Number(rounded[i]) + carry;
      output = String(next % 10) + output;
      carry = next > 9 ? 1 : 0;
    }
    rounded = (carry ? '1' : '') + output;
  }
  return precision ? rounded.slice(0, -precision) + '.' + rounded.slice(-precision) : rounded;
}
/** Decimal counter display; use MoneyInput/SlotText for exact integer-money contracts. */
export function formatCounter(value: number, format: CounterFormat): string {
  'worklet';
  const bounded = Math.min(Number.MAX_SAFE_INTEGER, Math.max(-Number.MAX_SAFE_INTEGER, value));
  const fixed = fixedDecimal(bounded * (format.scale ?? 1), format.precision);
  const split = fixed.split('.');
  let integer = split[0] ?? '0';
  if (format.group && integer.length >= format.minimumGroup) {
    const pieces: string[] = [];
    let size = format.primary;
    while (integer.length > size) {
      pieces.unshift(integer.slice(-size));
      integer = integer.slice(0, -size);
      size = format.secondary;
    }
    pieces.unshift(integer);
    integer = pieces.join(format.group);
  }
  const fraction = split[1];
  const ascii = integer + (fraction ? format.decimal + fraction : '');
  let localized = '';
  for (const character of ascii) {
    const code = character.charCodeAt(0) - 48;
    localized += code >= 0 && code <= 9 ? (format.digits[code] ?? character) : character;
  }
  const negative = value < 0 && Number(fixed) !== 0;
  return (
    (negative ? format.negativePrefix : format.positivePrefix) +
    localized +
    (negative ? format.negativeSuffix : format.positiveSuffix)
  );
}
