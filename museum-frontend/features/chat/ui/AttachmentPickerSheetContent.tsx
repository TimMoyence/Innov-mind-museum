import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/shared/ui/ThemeContext';
import { semantic, space, fontSize } from '@/shared/ui/tokens';

export interface AttachmentActions {
  readonly onTakePicture: () => void;
  readonly onPickImage: () => void;
  readonly onOpenScanner: () => void;
  readonly onCompareImage: () => void;
}

interface Choice {
  id: string;
  labelKey:
    | 'chat.attachmentPicker.camera'
    | 'chat.attachmentPicker.gallery'
    | 'chat.attachmentPicker.scan_cartel'
    | 'chat.attachmentPicker.compare';
  icon: ComponentProps<typeof Ionicons>['name'];
  action: keyof AttachmentActions;
}

const CHOICES: readonly Choice[] = [
  {
    id: 'camera',
    labelKey: 'chat.attachmentPicker.camera',
    icon: 'camera-outline',
    action: 'onTakePicture',
  },
  {
    id: 'gallery',
    labelKey: 'chat.attachmentPicker.gallery',
    icon: 'images-outline',
    action: 'onPickImage',
  },
  {
    id: 'scan-cartel',
    labelKey: 'chat.attachmentPicker.scan_cartel',
    icon: 'qr-code-outline',
    action: 'onOpenScanner',
  },
  {
    id: 'compare',
    labelKey: 'chat.attachmentPicker.compare',
    icon: 'git-compare-outline',
    action: 'onCompareImage',
  },
];

export function AttachmentPickerSheetContent({
  close,
  ...actions
}: AttachmentActions & { readonly close: () => void }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <View style={styles.row}>
      {CHOICES.map(({ id, labelKey, icon, action }) => (
        <Pressable
          key={id}
          testID={`attachment-picker-${id}`}
          onPress={() => {
            actions[action]();
            close();
          }}
          accessibilityRole="button"
          accessibilityLabel={t(labelKey)}
          style={[styles.tile, { backgroundColor: theme.surface }]}
        >
          <Ionicons name={icon} size={25} color={theme.primary} />
          <Text
            style={[styles.word, { color: theme.textPrimary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {t(labelKey)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space['2.5'],
    paddingHorizontal: semantic.screen.padding,
    paddingTop: space['6'],
    paddingBottom: space['10'],
  },
  tile: {
    flex: 1,
    minHeight: 92,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['2.5'],
    paddingHorizontal: space['1'],
    borderRadius: 20,
  },
  word: {
    fontSize: fontSize.sm,
    textAlign: 'center',
  },
});
