import type { ReactNode } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { forceOpaque } from './colorUtils';
import { KeyboardPage } from './KeyboardPage';
import { RoundButton } from './RoundButton';
import { useTheme } from './ThemeContext';
import { fontSize, semantic, space } from './tokens';

interface SheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly isHeldOpen?: boolean;
  readonly testID?: string;
  readonly fixedHeader?: ReactNode;
  readonly children: ReactNode;
}

export const Sheet = ({
  visible,
  onClose,
  isHeldOpen = false,
  testID,
  fixedHeader,
  children,
}: SheetProps) => {
  const { theme } = useTheme();
  const { bottom } = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      testID={testID}
    >
      <KeyboardPage style={[styles.page, { backgroundColor: theme.modalOverlay }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={isHeldOpen ? Keyboard.dismiss : onClose}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <View
          style={[
            styles.panel,
            { backgroundColor: forceOpaque(theme.cardBackground), borderColor: theme.cardBorder },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.separator }]} />
          {fixedHeader ? <View style={styles.inset}>{fixedHeader}</View> : null}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.inset,
              styles.content,
              { paddingBottom: bottom + semantic.screen.padding },
            ]}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardPage>
    </Modal>
  );
};

interface SheetHeaderProps {
  readonly title: string;
  readonly closeLabel: string;
  readonly onClose: () => void;
  readonly closeTestID: string;
  readonly titleTestID?: string;
}

export const SheetHeader = ({
  title,
  closeLabel,
  onClose,
  closeTestID,
  titleTestID,
}: SheetHeaderProps) => (
  <View style={styles.header}>
    <SheetTitle testID={titleTestID}>{title}</SheetTitle>
    <RoundButton testID={closeTestID} icon="close" label={closeLabel} onPress={onClose} />
  </View>
);

export const SheetTitle = ({ children, testID }: { children: string; testID?: string }) => {
  const { theme } = useTheme();
  return (
    <Text
      style={[styles.title, { color: theme.textPrimary }]}
      accessibilityRole="header"
      testID={testID}
    >
      {children}
    </Text>
  );
};

export const SheetText = ({ children }: { children: string }) => {
  const { theme } = useTheme();
  return <Text style={[styles.text, { color: theme.textSecondary }]}>{children}</Text>;
};

const styles = StyleSheet.create({
  page: { justifyContent: 'flex-end' },
  panel: {
    maxHeight: '85%',
    paddingTop: space['2'],
    borderTopLeftRadius: semantic.card.radius,
    borderTopRightRadius: semantic.card.radius,
    borderWidth: semantic.input.borderWidth,
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2 },
  inset: { paddingHorizontal: semantic.screen.padding, paddingTop: semantic.screen.gapSmall },
  content: { flexGrow: 1, justifyContent: 'center', gap: semantic.form.gap },
  header: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  title: { flexShrink: 1, flexGrow: 1, fontSize: fontSize.lg, fontWeight: '700' },
  text: { fontSize: fontSize.sm, lineHeight: fontSize.sm * 1.5 },
});
