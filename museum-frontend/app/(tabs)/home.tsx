import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { router } from 'expo-router';

import { TAB_BAR_FLOATING_GAP } from '@/app/(tabs)/_layout';
import {
  bringUnsentQuestionHome,
  changeHomeDraft,
  useHomeDraft,
} from '@/features/chat/application/openingQuestion';
import { useStartConversation } from '@/features/chat/application/useStartConversation';
import { ChatInvite } from '@/features/chat/ui/ChatInvite';
import { Composer } from '@/features/chat/ui/Composer';
import { HomeCard } from '@/features/home/ui/HomeCard';
import { useLocation } from '@/features/museum/application/useLocation';
import { ErrorState } from '@/shared/ui/ErrorState';
import { useKeyboardVisible } from '@/shared/ui/hooks/useKeyboardVisible';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { RoundButton } from '@/shared/ui/RoundButton';
import { semantic } from '@/shared/ui/tokens';

export default function HomeScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const tabBarSpace = useBottomTabBarHeight() + TAB_BAR_FLOATING_GAP + insets.bottom;
  const isKeyboardOpen = useKeyboardVisible();
  const location = useLocation();
  const draft = useHomeDraft();
  const { isCreating, error, setError, startConversation } = useStartConversation();

  useFocusEffect(bringUnsentQuestionHome);

  const ask = (question: string) => void startConversation({ question });

  return (
    <LiquidScreen
      contentStyle={[
        styles.screen,
        {
          paddingTop: insets.top + semantic.card.gapSmall,
          paddingBottom: semantic.card.gapSmall + (isKeyboardOpen ? 0 : tabBarSpace),
        },
      ]}
    >
      <KeyboardAvoidingView
        style={styles.page}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.settings}>
          <RoundButton
            testID="home-settings-button"
            icon="settings-outline"
            label={t('a11y.home.settings_gear')}
            hint={t('a11y.home.settings_gear_hint')}
            onPress={() => {
              router.push('/(stack)/settings');
            }}
          />
        </View>
        <ScrollView
          contentContainerStyle={styles.invitation}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <ChatInvite
            hasLocation={location.latitude !== null}
            isAskDisabled={isCreating}
            onCamera={() => void startConversation({ tool: 'camera' })}
            onAsk={ask}
          />
          {error ? (
            <ErrorState
              variant="inline"
              title={error}
              onDismiss={() => {
                setError(null);
              }}
              testID="error-notice"
            />
          ) : null}
          <HomeCard
            isHidden={isKeyboardOpen}
            location={location}
            startConversation={startConversation}
          />
        </ScrollView>
        <Composer
          text={draft}
          onChangeText={changeHomeDraft}
          onSend={() => {
            ask(draft.trim());
          }}
          isSending={isCreating}
          onSpeak={() => void startConversation({ tool: 'audio' })}
          onOpenAttachments={() => void startConversation({ tool: 'attach' })}
        />
      </KeyboardAvoidingView>
    </LiquidScreen>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: semantic.screen.padding },
  page: { flex: 1 },
  settings: { alignItems: 'flex-end' },
  invitation: { flexGrow: 1, justifyContent: 'center', gap: semantic.screen.gapSmall },
});
