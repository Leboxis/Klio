// swipeui:sheet@1.8.1
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { GlassSurface } from '@/components/swipeui/glass/glass-surface';
import { Pressable } from '@/components/swipeui/ui/pressable';
import { Text } from '@/components/swipeui/ui/text';
import { SheetGlyph } from '@/components/swipeui/sheet/sheet-icons';
import type { SheetIconName } from '@/components/swipeui/sheet/sheet-icons';

/** Measured on iOS 26 sheets, in points: a 44 glass button 16 below the top and 16 from the side. */
const EDGE = 16;
const HEADER_TOP = 16;
const HEADER = 44;

/** The header's words, for translation. */
export type SheetHeaderMessages = {
  /** The ✕ on the first page. @default 'Close' */
  close?: string;
  /** The ‹ on a pushed page. @default 'Back' */
  back?: string;
};

/** A 44 point glass circle holding one glyph, as iOS 26 sheets draw their header buttons. */
function GlassCircle({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: SheetIconName;
  label: string;
  onPress?: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      onPress={onPress}
      haptics
      testID={testID}
      className="min-h-0 min-w-0 rounded-full"
      style={{ width: HEADER, height: HEADER }}
    >
      <GlassSurface
        tinted
        pointerEvents="none"
        className="flex-1 items-center justify-center rounded-full"
      >
        <SheetGlyph name={icon} size={24} tint="--color-foreground" />
      </GlassSurface>
    </Pressable>
  );
}

export type SheetHeaderProps = {
  /** The centred title, read as a heading. */
  title: string;
  /** Shows ‹ instead of ✕, for a pushed page, and is called by it. */
  onBack?: () => void;
  /** The ✕ on the first page. */
  onClose?: () => void;
  /** At the trailing end, such as a text button. */
  trailing?: ReactNode;
  /** Replaces the built-in words. @default English */
  messages?: SheetHeaderMessages;
  /** Its button gets `${testID}-close` or `${testID}-back`. */
  testID?: string;
};

/**
 * An iOS 26 sheet header: a glass ✕ (or ‹ on a pushed page) at the leading edge, a centred
 * headline title and an optional control at the trailing end. Pass it as the sheet's `header`.
 */
export function SheetHeader({
  title,
  onBack,
  onClose,
  trailing,
  messages,
  testID,
}: SheetHeaderProps) {
  const part = (suffix: string) => (testID ? `${testID}-${suffix}` : undefined);
  return (
    <View
      className="flex-row items-center"
      style={{ paddingTop: HEADER_TOP, paddingHorizontal: EDGE, height: HEADER_TOP + HEADER }}
    >
      <View className="flex-1 items-start">
        <GlassCircle
          icon={onBack ? 'back' : 'close'}
          label={onBack ? (messages?.back ?? 'Back') : (messages?.close ?? 'Close')}
          onPress={onBack ?? onClose}
          testID={part(onBack ? 'back' : 'close')}
        />
      </View>
      <Text className="shrink" variant="headline" numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      <View className="flex-1 items-end">{trailing}</View>
    </View>
  );
}

/** A text button for a sheet header's trailing end, such as "All photos". */
export function SheetTextButton({
  label,
  onPress,
  testID,
}: {
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      onPress={onPress}
      haptics={false}
      testID={testID}
      className="min-h-11 justify-center rounded-none"
    >
      <Text className="text-muted-foreground">{label}</Text>
    </Pressable>
  );
}
