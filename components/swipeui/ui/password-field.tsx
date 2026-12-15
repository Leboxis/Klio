// swipeui:password-field@1.1.0
import { forwardRef, useState } from 'react';
import { Platform } from 'react-native';
import { TextField } from '@/components/swipeui/ui/text-field';
import type { TextFieldProps, TextFieldRef } from '@/components/swipeui/ui/text-field';
import { useField } from '@/components/swipeui/ui/field';
import { FieldAction } from '@/components/swipeui/ui/field';
import { IconMorph } from '@/components/swipeui/ui/icon-morph';

export type PasswordFieldProps = Omit<
  TextFieldProps,
  'secureTextEntry' | 'autoComplete' | 'textContentType' | 'suffix'
> & {
  /** Password-manager intent. @default 'current' */
  purpose?: 'current' | 'new';
};
/** Secure text with a named reveal control and platform-specific password-manager hints. */
export const PasswordField = forwardRef<TextFieldRef, PasswordFieldProps>(function PasswordField(
  { purpose = 'current', ...props },
  ref,
) {
  const [revealed, setRevealed] = useState(false);
  const field = useField();
  const hints =
    Platform.OS === 'ios'
      ? { textContentType: purpose === 'new' ? ('newPassword' as const) : ('password' as const) }
      : {
          autoComplete:
            purpose === 'new' ? ('new-password' as const) : ('current-password' as const),
        };
  return (
    <TextField
      autoCapitalize="none"
      autoCorrect={false}
      {...hints}
      {...props}
      ref={ref}
      secureTextEntry={!revealed}
      suffix={
        <FieldAction
          accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
          accessibilityRole="button"
          accessibilityState={{ checked: revealed }}
          disabled={props.disabled || field?.disabled || props.editable === false}
          motion={props.motion}
          haptics={props.haptics !== false}
          size={props.size}
          testID={props.testID ? `${props.testID}-reveal` : undefined}
          onPress={() => setRevealed(!revealed)}
          icon={({ color, size }) => (
            <IconMorph
              name="eye-off"
              state={!revealed}
              color={color}
              size={size}
              motion={props.motion}
            />
          )}
        />
      }
    />
  );
});
