// swipeui:selection-core@1.1.1
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { Platform, View } from 'react-native';
import type { LayoutChangeEvent, ScrollView, StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useCSSVariable } from 'uniwind';
import { cn } from '@/components/swipeui/lib/cn';
import type { MotionOverride } from '@/components/swipeui/lib/motion';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';
import { useGroupRadius } from '@/components/swipeui/ui/field';
import { highlightMatch } from '@/components/swipeui/lib/match-options';
import { SelectionGlyph } from '@/components/swipeui/lib/selection-glyph';
import { resolveSelectionMessages } from '@/components/swipeui/lib/selection-types';
import type { SelectionGroup, SelectionMessages, SelectionOption } from '@/components/swipeui/lib/selection-types';
import { useRovingKeys, useTypeahead } from '@/components/swipeui/lib/use-roving-keys';
import type { SelectionKeyEvent } from '@/components/swipeui/lib/use-roving-keys';
import {
  useItemFrames,
  useSelectionHighlight,
  useSelectionHighlightStyle,
} from '@/components/swipeui/lib/use-selection-highlight';
import type {
  ItemFrame,
  SelectionHighlightMode,
  SelectionHighlightValues,
} from '@/components/swipeui/lib/use-selection-highlight';

/** Rows never scale when pressed; the highlight answers instead. */
const STILL: MotionOverride = { pressScale: 1 };
/** Removes the browser's focus outline on the web. */
// React Native's style type has no `outlineStyle: 'none'`; react-native-web passes it through.
const NO_OUTLINE = { outlineStyle: 'none', outlineWidth: 0 } as unknown as ViewStyle;
/** How much of the list stays visible above the chosen row when it opens scrolled to it. */
const CONTEXT_ABOVE = 52;
/** Icon size inside rows. */
const ROW_ICON = 20;
/** Size of the drawn check and checkbox. */
const MARK = 20;

/**
 * Options in display order: ungrouped options first, then each group in `groups` order (groups
 * that aren't listed follow in the order they first appear). Keys, cycling and highlights all use
 * this order, so pass the same list to them.
 */
export function orderOptions<O extends Pick<SelectionOption, 'group' | 'label'>>(
  options: readonly O[],
  groups?: readonly SelectionGroup[],
): O[] {
  if (!options.some((option) => option.group)) return [...options];
  const keys: string[] = (groups ?? []).map((group) => group.key);
  for (const option of options)
    if (option.group && !keys.includes(option.group)) keys.push(option.group);
  return [
    ...options.filter((option) => !option.group),
    ...keys.flatMap((key) => options.filter((option) => option.group === key)),
  ];
}

export type OptionListProps<T extends string = string> = {
  /** The options, in display order (see `orderOptions` for grouped lists). */
  options: readonly SelectionOption<T>[];
  /** The chosen values. */
  value: readonly T[];
  /** An option was pressed (or chosen with Enter or Space). Disabled options never report. */
  onPick: (value: T) => void;
  /** Checkbox rows for several choices, instead of a single choice with a trailing check. @default false */
  multiple?: boolean;
  /** Group headings, in order. Options name them through `group`. */
  groups?: readonly SelectionGroup[];
  /** One highlight that glides to the chosen (or active) row; `none` draws nothing. @default 'glide' */
  highlight?: SelectionHighlightMode;
  /** The row a drag is over, or keyboard focus a parent owns. Overrides the list's own keyboard row. */
  activeValue?: T | null;
  /** The keyboard moved the active row. */
  onActiveChange?: (value: T) => void;
  /** Bold the letters that match this search. */
  query?: string;
  /** Whether matched letters are bold. @default true */
  highlightMatches?: boolean;
  /** Arrows, Home/End, PageUp/PageDown, Enter and Space on the web (one focus stop). @default true */
  keyboard?: boolean;
  /** Typing letters jumps to the next matching row. @default true */
  typeahead?: boolean;
  /** Escape pressed inside the list. */
  onEscape?: () => void;
  /** Gets the row that should take focus first: the chosen one, or the first enabled one. */
  focusRef?: RefObject<ComponentRef<typeof View> | null>;
  /** Scroll this view so the chosen row is in sight after the first layout. Assumes the list is a direct child of its content. */
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  /** Reports each row's frame in the list's own coordinates, for hit-testing a drag. */
  onRowFrames?: (frames: readonly (ItemFrame | undefined)[]) => void;
  /** Reports the list's frame inside its parent. */
  onLayout?: (event: LayoutChangeEvent) => void;
  /** Disable every row. @default false */
  disabled?: boolean;
  /** Row height: 44pt, or 52pt for roomy lists. Rows grow with Dynamic Type either way. @default 'md' */
  size?: 'md' | 'lg';
  /** Built-in strings. @default SELECTION_MESSAGES (English) */
  messages?: Partial<SelectionMessages>;
  /** Highlight and mark motion. @default the app's feel */
  motion?: MotionOverride;
  /** Classes on the list. */
  className?: string;
  /** List style. */
  style?: StyleProp<ViewStyle>;
  /** List identifier; rows append `-<value>` (their measured wrapper `-<value>-slot`), the highlight `-highlight`, the empty state `-empty`. */
  testID?: string;
};

/**
 * Option rows for a popover or a sheet: optional group headings, leading icons, a second line,
 * trailing detail and badges, disabled reasons, an empty state, bold search matches, and one
 * highlight that glides between rows. A single choice shows a check that draws itself on; several
 * choices show checkboxes. It renders plain rows (no virtualised list), so it is safe inside a
 * popover's scroll view; long lists belong in a sheet.
 */
export function OptionList<T extends string>({
  options,
  value,
  onPick,
  multiple = false,
  groups,
  highlight = 'glide',
  activeValue,
  onActiveChange,
  query = '',
  highlightMatches = true,
  keyboard = true,
  typeahead = true,
  onEscape,
  focusRef,
  scrollRef,
  onRowFrames,
  onLayout,
  disabled = false,
  size = 'md',
  messages: messagesProp,
  motion,
  className,
  style,
  testID,
}: OptionListProps<T>) {
  const messages = resolveSelectionMessages(messagesProp);
  const { frames, onItemLayout } = useItemFrames(options.length);
  const [keyActive, setKeyActive] = useState<T | null>(null);
  const [listY, setListY] = useState(0);
  const rows = useRef(new Map<T, ComponentRef<typeof View>>());
  const isDisabled = useCallback(
    (index: number) => disabled || Boolean(options[index]?.disabled),
    [disabled, options],
  );
  const firstChosen = options.findIndex((option) => value.includes(option.value));
  const firstEnabled = options.findIndex((option) => !option.disabled);
  const entry = firstChosen >= 0 ? firstChosen : firstEnabled;
  const activeKey = activeValue !== undefined && activeValue !== null ? activeValue : keyActive;
  const activeIndex =
    activeKey === null ? -1 : options.findIndex((option) => option.value === activeKey);
  // A single choice rests on the chosen row; several choices only highlight the active row.
  const target = activeIndex >= 0 ? activeIndex : multiple ? -1 : firstChosen;
  const { values: highlightValues } = useSelectionHighlight({
    frames,
    index: target,
    mode: highlight,
    motion,
  });
  useEffect(() => {
    onRowFrames?.(frames);
  }, [frames, onRowFrames]);
  // Open scrolled to the chosen row, once its frame is known.
  const scrolled = useRef(false);
  const chosenFrame = firstChosen >= 0 ? frames[firstChosen] : undefined;
  useEffect(() => {
    if (scrolled.current || !scrollRef || !chosenFrame) return;
    scrolled.current = true;
    // Leave a row's height above it, so the previous row or the group heading stays in sight.
    scrollRef.current?.scrollTo({
      y: Math.max(0, listY + chosenFrame.y - CONTEXT_ABOVE),
      animated: false,
    });
  }, [chosenFrame, listY, scrollRef]);

  const move = useCallback(
    (index: number) => {
      const option = options[index];
      if (!option) return;
      setKeyActive(option.value);
      onActiveChange?.(option.value);
      rows.current.get(option.value)?.focus?.();
    },
    [onActiveChange, options],
  );
  const pick = useCallback(
    (index: number) => {
      const option = options[index];
      if (option && !isDisabled(index)) onPick(option.value);
    },
    [isDisabled, onPick, options],
  );
  const current = activeIndex >= 0 ? activeIndex : entry;
  const roving = useRovingKeys({
    count: options.length,
    active: current,
    onActiveChange: move,
    onSelect: pick,
    onEscape,
    isDisabled,
  });
  const labels = useMemo(() => options.map((option) => option.label), [options]);
  const typed = useTypeahead({
    labels,
    active: current,
    onMatch: move,
    isDisabled,
    enabled: typeahead,
  });
  const onKeyDown = useCallback(
    (event: SelectionKeyEvent) => {
      if (!keyboard) return;
      const key = event.nativeEvent?.key ?? event.key ?? '';
      if (roving.handleKey(key) || typed.handleKey(key)) {
        event.preventDefault?.();
        event.stopPropagation?.();
      }
    },
    [keyboard, roving, typed],
  );

  // Rows can hold a description, so a fully round control radius stops at the card radius.
  const radius = Math.max(4, useGroupRadius() - 4);
  const sections = useMemo(() => {
    const out: { header?: string; key: string; start: number; items: SelectionOption<T>[] }[] = [];
    options.forEach((option, index) => {
      const group = option.group ?? '';
      const last = out[out.length - 1];
      if (last && last.key === group) last.items.push(option);
      else
        out.push({
          key: group,
          header: group
            ? (groups?.find((entry) => entry.key === group)?.label ?? group)
            : undefined,
          start: index,
          items: [option],
        });
    });
    return out;
  }, [groups, options]);
  const part = (suffix: string) => (testID ? `${testID}-${suffix}` : undefined);
  if (options.length === 0) return <OptionEmpty text={messages.noMatches} testID={part('empty')} />;
  return (
    <View
      className={cn('relative', className)}
      style={style}
      onLayout={(event) => {
        setListY(event.nativeEvent.layout.y);
        onLayout?.(event);
      }}
      // Typed as React Native's key event; on the web it receives the DOM event.
      onKeyDown={keyboard ? (onKeyDown as never) : undefined}
      testID={testID}
    >
      {highlight === 'glide' ? (
        <View pointerEvents="none" className="absolute inset-0" style={{ direction: 'ltr' }}>
          <Highlight values={highlightValues} radius={radius} testID={part('highlight')} />
        </View>
      ) : null}
      {sections.map((section) => (
        // A fragment, not a view: every row stays a direct child of the list, so all row frames
        // share the list's coordinates (the highlight and drag hit-testing read them).
        <Fragment key={section.key || '-'}>
          {section.header ? <OptionGroupHeader label={section.header} /> : null}
          {section.items.map((option, offset) => {
            const index = section.start + offset;
            const selected = value.includes(option.value);
            return (
              <View
                key={option.value}
                onLayout={onItemLayout(index)}
                collapsable={false}
                testID={part(`${option.value}-slot`)}
              >
                <OptionRow
                  option={option}
                  selected={selected}
                  active={index === activeIndex}
                  indicated={highlight === 'glide' && index === target}
                  multiple={multiple}
                  disabled={isDisabled(index)}
                  focusable={keyboard ? roving.tabIndex(index) === 0 : undefined}
                  query={highlightMatches ? query : ''}
                  size={size}
                  radius={radius}
                  unavailable={messages.unavailable}
                  motion={motion}
                  onPress={() => pick(index)}
                  rowRef={(node) => {
                    if (node) rows.current.set(option.value, node);
                    else rows.current.delete(option.value);
                    if (focusRef && index === entry) focusRef.current = node;
                  }}
                  testID={part(option.value)}
                />
              </View>
            );
          })}
        </Fragment>
      ))}
    </View>
  );
}

function Highlight({
  values,
  radius,
  testID,
}: {
  values: SelectionHighlightValues;
  radius: number;
  testID?: string;
}) {
  const style = useSelectionHighlightStyle(values, 'y');
  return (
    <Animated.View
      className="absolute left-0 top-0 bg-foreground/8"
      style={[{ borderRadius: radius }, style]}
      testID={testID}
    />
  );
}

export type OptionRowProps<T extends string = string> = {
  /** The option drawn. */
  option: SelectionOption<T>;
  /** Whether it's chosen. */
  selected: boolean;
  /** Whether a drag or the keyboard is on it. */
  active?: boolean;
  /** Whether the list's highlight sits on it, so the browser's focus outline would double it. */
  indicated?: boolean;
  /** A checkbox row rather than a single choice. */
  multiple?: boolean;
  /** Can't be chosen. */
  disabled?: boolean;
  /** Whether the row is the group's focus stop on the web. */
  focusable?: boolean;
  /** Bold the letters matching this. */
  query?: string;
  /** Row height. */
  size?: 'md' | 'lg';
  /** Corner radius of the row's press area, matching the highlight. */
  radius?: number;
  /** Spoken after a disabled row's name when it has no reason. */
  unavailable?: string;
  /** Mark motion. */
  motion?: MotionOverride;
  /** Pressed. */
  onPress: () => void;
  /** The row's pressable. */
  rowRef?: (node: ComponentRef<typeof View> | null) => void;
  /** Row identifier; the mark appends `-mark`. */
  testID?: string;
};

/** One option row: icon, label (bold when chosen) with its second line, badge, detail and mark. */
export function OptionRow<T extends string>({
  option,
  selected,
  active = false,
  indicated = false,
  multiple = false,
  disabled = false,
  focusable,
  query = '',
  size = 'md',
  radius,
  unavailable = 'Unavailable',
  motion,
  onPress,
  rowRef,
  testID,
}: OptionRowProps<T>) {
  const [foreground, muted, primaryForeground] = useCSSVariable([
    '--color-foreground',
    '--color-muted-foreground',
    '--color-primary-foreground',
  ]);
  const second = disabled && option.disabledReason ? option.disabledReason : option.description;
  const hint =
    disabled && option.disabled ? (option.disabledReason ?? unavailable) : option.description;
  const iconColour = String(disabled ? muted : foreground);
  return (
    <Pressable
      ref={rowRef}
      motion={STILL}
      haptics={false}
      disabled={disabled}
      focusable={focusable}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityLabel={option.detail ? `${option.label}, ${option.detail}` : option.label}
      accessibilityHint={hint}
      accessibilityState={{ checked: selected, selected: active || undefined }}
      onPress={onPress}
      className={cn(
        'min-w-0 flex-row items-center gap-3 px-3 disabled:opacity-100',
        size === 'lg' ? 'min-h-control-lg py-2.5' : 'min-h-control-md py-2',
      )}
      style={[
        radius === undefined ? undefined : { borderRadius: radius },
        // The highlight is the focus indicator; drop the browser outline only while it shows here.
        Platform.OS === 'web' && indicated ? NO_OUTLINE : undefined,
      ]}
      testID={testID}
    >
      {multiple ? (
        <View
          pointerEvents="none"
          className={cn(
            'items-center justify-center',
            selected ? 'bg-primary' : 'bg-foreground/8',
            disabled && 'opacity-50',
          )}
          style={{ width: MARK, height: MARK, borderRadius: Math.min(6, (radius ?? 8) / 2) }}
        >
          <SelectionGlyph
            name="check"
            active={selected}
            color={String(primaryForeground)}
            size={16}
            strokeWidth={3}
            motion={motion}
            testID={testID ? `${testID}-mark` : undefined}
          />
        </View>
      ) : null}
      {option.icon ? (
        <View pointerEvents="none" accessible={false}>
          {typeof option.icon === 'function'
            ? option.icon({ color: iconColour, size: ROW_ICON })
            : option.icon}
        </View>
      ) : null}
      <View className="min-w-0 flex-1 gap-0.5" pointerEvents="none">
        <View className="min-w-0 flex-row items-center gap-2">
          <MatchLabel
            label={option.label}
            query={query}
            className={cn(
              'shrink text-body',
              selected && !multiple && 'font-semibold',
              disabled ? 'text-muted-foreground' : 'text-foreground',
            )}
          />
          {option.badge ? (
            <View className="shrink-0 rounded-full bg-primary/12 px-2 py-0.5">
              <Text className="text-caption-1 font-semibold text-primary" numberOfLines={1}>
                {option.badge}
              </Text>
            </View>
          ) : null}
        </View>
        {second ? (
          // In a row, so it starts at the same edge as the label in right-to-left layouts too.
          <View className="min-w-0 flex-row">
            <Text className="shrink text-footnote text-muted-foreground" numberOfLines={2}>
              {second}
            </Text>
          </View>
        ) : null}
      </View>
      {option.detail ? (
        <Text
          className="shrink-0 text-subheadline text-muted-foreground"
          numberOfLines={1}
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {option.detail}
        </Text>
      ) : null}
      {multiple ? null : (
        <View pointerEvents="none" style={{ width: MARK, height: MARK }}>
          <SelectionGlyph
            name="check"
            active={selected}
            size={MARK}
            motion={motion}
            testID={testID ? `${testID}-mark` : undefined}
          />
        </View>
      )}
    </Pressable>
  );
}

/** A label with the matched letters in bold. */
function MatchLabel({
  label,
  query,
  className,
}: {
  label: string;
  query: string;
  className?: string;
}): ReactNode {
  const segments = highlightMatch(label, query);
  if (segments.length === 1)
    return (
      <Text className={className} numberOfLines={1}>
        {label}
      </Text>
    );
  return (
    <Text className={className} numberOfLines={1}>
      {segments.map((segment, index) => (
        <Text key={index} className={segment.match ? 'font-bold' : undefined}>
          {segment.text}
        </Text>
      ))}
    </Text>
  );
}

/** A group heading inside an option list. */
export function OptionGroupHeader({ label, testID }: { label: string; testID?: string }) {
  return (
    <View className="px-3 pb-1 pt-3" accessible accessibilityRole="header" testID={testID}>
      <Text className="text-footnote font-semibold text-muted-foreground">{label}</Text>
    </View>
  );
}

/** The empty state, announced politely. */
export function OptionEmpty({ text, testID }: { text: string; testID?: string }) {
  return (
    <View className="min-h-11 items-center justify-center px-3 py-3" testID={testID}>
      <Text accessibilityLiveRegion="polite" className="text-subheadline text-muted-foreground">
        {text}
      </Text>
    </View>
  );
}
