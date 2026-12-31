import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space } from './tokens';

type IoniconsName = ComponentProps<typeof Ionicons>['name'];

export type FormInputVariant = 'text' | 'email' | 'password' | 'password-new';

const KEYBOARDS: Record<FormInputVariant, TextInputProps> = {
  text: {
    secureTextEntry: false,
    autoCapitalize: 'sentences',
    keyboardType: 'default',
    autoComplete: 'off',
    textContentType: 'none',
  },
  email: {
    secureTextEntry: false,
    autoCapitalize: 'none',
    autoCorrect: false,
    keyboardType: 'email-address',
    autoComplete: 'email',
    textContentType: 'emailAddress',
  },
  password: {
    secureTextEntry: true,
    autoCapitalize: 'none',
    autoCorrect: false,
    keyboardType: 'default',
    autoComplete: 'current-password',
    textContentType: 'password',
  },
  'password-new': {
    secureTextEntry: true,
    autoCapitalize: 'none',
    autoCorrect: false,
    keyboardType: 'default',
    autoComplete: 'new-password',
    textContentType: 'newPassword',
  },
};

interface FormInputProps {
  icon: IoniconsName;
  label?: string;
  placeholder?: string;
  multiline?: boolean;
  editable?: boolean;
  value: string;
  onChangeText: (text: string) => void;
  variant?: FormInputVariant;
  testID?: string;
  accessibilityLabel?: string;
  onBlur?: TextInputProps['onBlur'];
  error?: string;
  errorTestID?: string;
}

export function FormInput({
  icon,
  label,
  placeholder,
  multiline,
  editable,
  value,
  onChangeText,
  variant = 'text',
  testID,
  accessibilityLabel,
  onBlur,
  error,
  errorTestID,
}: FormInputProps) {
  const { theme } = useTheme();

  const shellBorderColor = error ? theme.danger : theme.cardBorder;
  const resolvedErrorTestID = errorTestID ?? (testID ? `${testID}-error` : undefined);

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={[styles.label, { color: theme.textPrimary }]}>{label}</Text> : null}
      <View
        style={[
          styles.inputShell,
          { borderColor: shellBorderColor, backgroundColor: theme.inputBackground },
        ]}
      >
        <Ionicons name={icon} size={20} color={theme.textSecondary} />
        <TextInput
          style={[styles.input, multiline && styles.multiline, { color: theme.textPrimary }]}
          multiline={multiline}
          editable={editable}
          placeholder={placeholder}
          placeholderTextColor={theme.placeholderText}
          value={value}
          onChangeText={onChangeText}
          onBlur={onBlur}
          {...KEYBOARDS[variant]}
          testID={testID}
          accessibilityLabel={accessibilityLabel ?? label ?? placeholder}
        />
      </View>
      {error ? (
        <Text
          testID={resolvedErrorTestID}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.errorText, { color: theme.danger }]}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: space['1'],
  },
  inputShell: {
    borderRadius: semantic.input.radius,
    borderWidth: semantic.input.borderWidth,
    minHeight: semantic.button.heightApple,
    paddingHorizontal: semantic.input.paddingCompact,
    flexDirection: 'row',
    alignItems: 'center',
    gap: semantic.card.gapSmall,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: space['2'],
  },
  multiline: {
    minHeight: space['20'],
    textAlignVertical: 'top',
  },
  label: {
    fontSize: semantic.form.labelSize,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 13,
    paddingHorizontal: space['1'],
  },
});
