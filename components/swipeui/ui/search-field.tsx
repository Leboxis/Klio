// swipeui:search-field@2.0.0
import { forwardRef } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useCSSVariable } from 'uniwind';
import { TextField } from '@/components/swipeui/ui/text-field';
import type { TextFieldProps, TextFieldRef } from '@/components/swipeui/ui/text-field';
import { FieldAction, FieldGlyph, useField } from '@/components/swipeui/ui/field';
import { useControllableState } from '@/components/swipeui/hooks/use-controllable-state';

/** A decorative search glyph, authored from circle/line geometry. */
export function SearchIcon() {
  const color = useCSSVariable('--color-muted-foreground');
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" accessible={false}>
      <Circle cx={10} cy={10} r={6} fill="none" stroke={String(color)} strokeWidth={2} />
      <Path d="M15 15L21 21" stroke={String(color)} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}
export type SearchFieldProps = TextFieldProps & {
  /** Called after the in-field clear action clears the query. */
  onCancel?: () => void;
  /** Called when the keyboard Search action is accepted; network work stays in the application. */
  onSearch?: (value: string) => void;
  /** Keep a close action available for composed expanding searches even with no query. @default false */
  closeWhenEmpty?: boolean;
  /** Show the in-field clear icon when there is text (1.x alias). @default true */
  showCancel?: boolean;
};
/** Search entry with explicit clear, cancel and submission actions. */
export const SearchField = forwardRef<TextFieldRef, SearchFieldProps>(function SearchField(
  {
    value,
    defaultValue = '',
    onValueChange,
    onChangeText,
    onCancel,
    onSearch,
    showCancel = true,
    closeWhenEmpty = false,
    className,
    style,
    onSubmitEditing,
    ...props
  },
  ref,
) {
  const field = useField();
  const [query, setQuery] = useControllableState({
    value,
    defaultValue,
    onChange: (next) => {
      onValueChange?.(next);
      onChangeText?.(next);
    },
  });
  return (
    <View className={className} style={style}>
      <View className="flex-row items-end gap-2">
        <View className="flex-1">
          <TextField
            {...props}
            ref={ref}
            accessibilityLabel={props.accessibilityLabel ?? props.label ?? 'Search'}
            value={query}
            onValueChange={setQuery}
            prefix={props.prefix ?? <SearchIcon />}
            clearable={false}
            clearButton="never"
            suffix={
              (query || closeWhenEmpty) && showCancel ? (
                <FieldAction
                  accessibilityLabel={props.messages?.clear ?? (query ? 'Clear search' : 'Close search')}
                  disabled={props.disabled || field?.disabled || props.editable === false}
                  size={props.size}
                  motion={props.motion}
                  haptics={props.haptics !== false}
                  testID={props.testID ? `${props.testID}-cancel` : undefined}
                  icon={({ color, size }) => <FieldGlyph name="clear" color={color} size={size} />}
                  onPress={() => {
                    setQuery('');
                    onCancel?.();
                  }}
                />
              ) : (
                props.suffix
              )
            }
            returnKeyType="search"
            onSubmitEditing={(event) => {
              onSubmitEditing?.(event);
              if (!event.isDefaultPrevented?.()) onSearch?.(query);
            }}
          />
        </View>
      </View>
    </View>
  );
});
