import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/shared/ui/ThemeContext';
import { fontSize, semantic, space } from '@/shared/ui/tokens';

interface SheetChoiceProps {
  readonly icon: ComponentProps<typeof Ionicons>['name'];
  readonly label: string;
  readonly role?: 'button' | 'checkbox' | 'switch';
  readonly isChecked?: boolean;
  readonly isDisabled?: boolean;
  readonly onPress: () => void;
}

export const SheetChoice = ({
  icon,
  label,
  role = 'button',
  isChecked,
  isDisabled = false,
  onPress,
}: SheetChoiceProps) => {
  const { theme } = useTheme();
  return (
    <Pressable
      style={[styles.choice, { borderBottomColor: theme.separator }]}
      disabled={isDisabled}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityState={{ checked: isChecked, disabled: isDisabled }}
    >
      <Ionicons name={icon} size={20} color={isChecked ? theme.primary : theme.textPrimary} />
      <Text style={[styles.label, { color: theme.textPrimary }]}>{label}</Text>
      {isChecked ? <Ionicons name="checkmark" size={20} color={theme.primary} /> : null}
    </Pressable>
  );
};

interface SheetMenuProps {
  readonly close: () => void;
  readonly children: ReactNode;
}

export const SheetMenu = ({ close, children }: SheetMenuProps) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <View style={styles.sheet}>
      <View style={[styles.handle, { backgroundColor: theme.cardBorder }]} />
      {children}
      <Pressable
        style={styles.cancel}
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel={t('a11y.contextMenu.cancel')}
      >
        <Text style={[styles.cancelLabel, { color: theme.textSecondary }]}>
          {t('common.cancel')}
        </Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  sheet: {
    paddingHorizontal: semantic.modal.padding,
    paddingTop: semantic.card.paddingCompact,
    paddingBottom: space['3'],
  },
  handle: {
    alignSelf: 'center',
    width: space['9'],
    height: space['1'],
    borderRadius: space['0.5'],
    marginBottom: semantic.screen.gap,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: semantic.card.gap,
    paddingVertical: space['3.5'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: {
    flex: 1,
    fontSize: fontSize.base,
    fontWeight: '500',
  },
  cancel: {
    marginTop: semantic.card.gap,
    alignItems: 'center',
    paddingVertical: space['3.5'],
  },
  cancelLabel: {
    fontSize: fontSize.base,
    fontWeight: '600',
  },
});
