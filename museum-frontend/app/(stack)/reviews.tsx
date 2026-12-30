import { useCallback, useEffect, useRef, useState } from 'react';
import { clampChars, isWithinLimit, TEXT_LIMITS } from '@musaium/shared/validation';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Dimensions,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useTranslation } from 'react-i18next';
import * as Haptics from 'expo-haptics';

import { useReviews } from '@/features/review/application/useReviews';
import { Confetti } from '@/shared/ui/Confetti';
import { semantic, space, fontSize } from '@/shared/ui/tokens';
import { ReviewCard } from '@/features/review/ui/ReviewCard';
import { NpsScale } from '@/features/review/ui/NpsScale';
import type { ReviewDTO } from '@/features/review/infrastructure/reviewApi';
import {
  sessionsByRecency,
  useChatSessionStore,
} from '@/features/chat/infrastructure/chatSessionStore';
import { EmptyState } from '@/shared/ui/EmptyState';
import { FormInput } from '@/shared/ui/FormInput';
import { GlassCard } from '@/shared/ui/GlassCard';
import { KeyboardPage } from '@/shared/ui/KeyboardPage';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { useTheme } from '@/shared/ui/ThemeContext';

export default function ReviewsScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const {
    reviews,
    stats,
    loading,
    error,
    hasMore,
    submitLoading,
    submitError,
    loadMore,
    submitReview,
    clearSubmitError,
  } = useReviews();

  const [showForm, setShowForm] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const [showConfetti, setShowConfetti] = useState(false);
  const reduceMotionRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (!cancelled) reduceMotionRef.current = enabled;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const canSubmit = rating !== null && isWithinLimit(comment.trim(), TEXT_LIMITS.reviewComment);

  const onSubmit = useCallback(async () => {
    if (!canSubmit) return;
    const { sessions } = useChatSessionStore.getState();
    const sessionId = sessionsByRecency(sessions)[0]?.[0];
    const ok = await submitReview(rating, comment.trim(), sessionId);
    if (ok) {
      setSubmitted(true);
      setShowForm(false);
      setRating(null);
      setComment('');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (!reduceMotionRef.current) {
        setShowConfetti(true);
        setTimeout(() => {
          setShowConfetti(false);
        }, 1500);
      }
    }
  }, [canSubmit, rating, comment, submitReview]);

  const renderHeader = () => (
    <View style={styles.headerSection}>
      <GlassCard>
        {stats ? (
          <View style={styles.statsRow}>
            <View style={styles.statsLeft}>
              <Text style={[styles.avgNumber, { color: theme.textPrimary }]}>
                {stats.average.toFixed(1)}
              </Text>
              <Text style={[styles.avgScale, { color: theme.textSecondary }]}>
                {t('reviews.averageOutOf10')}
              </Text>
            </View>
            <Text style={[styles.reviewCount, { color: theme.textSecondary }]}>
              {t('reviews.reviewCount', { count: stats.count })}
            </Text>
          </View>
        ) : loading ? (
          <ActivityIndicator color={theme.primary} />
        ) : null}
      </GlassCard>

      {submitted ? (
        <GlassCard>
          <Text style={[styles.successText, { color: theme.success }]}>{t('reviews.success')}</Text>
        </GlassCard>
      ) : showForm ? (
        <GlassCard title={t('reviews.writeReview')}>
          <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
            {t('reviews.npsLabel')}
          </Text>
          <NpsScale value={rating} onChange={setRating} />
          <FormInput
            testID="reviews-comment-input"
            icon="chatbubble-outline"
            placeholder={t('reviews.commentPlaceholder')}
            accessibilityLabel={t('a11y.reviews.comment_input')}
            multiline
            value={comment}
            onChangeText={(text) => {
              setComment(clampChars(text, TEXT_LIMITS.reviewComment.max));
              clearSubmitError();
            }}
            error={submitError ?? undefined}
          />
          <LiquidButton
            label={t('reviews.submit')}
            loading={submitLoading}
            disabled={!canSubmit}
            onPress={onSubmit}
          />
        </GlassCard>
      ) : (
        <LiquidButton
          label={t('reviews.writeReview')}
          onPress={() => {
            setShowForm(true);
          }}
        />
      )}
    </View>
  );

  const renderItem = useCallback(
    ({ item }: { item: ReviewDTO }) => <ReviewCard review={item} />,
    [],
  );

  const renderEmpty = () => {
    if (loading) return null;
    return (
      <EmptyState
        variant="reviews"
        title={t('empty.reviews.title')}
        description={t('empty.reviews.description')}
        testID="reviews-empty-state"
      />
    );
  };

  const renderFooter = () => {
    if (!hasMore || !loading) return null;
    return (
      <View style={styles.footerLoader}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  };

  return (
    <LiquidScreen title={t('reviews.title')}>
      {error && !reviews.length ? (
        <View style={styles.emptyContainer}>
          <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text>
        </View>
      ) : (
        <KeyboardPage>
          <FlashList
            data={reviews}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            ListHeaderComponent={renderHeader()}
            ListEmptyComponent={renderEmpty}
            ListFooterComponent={renderFooter}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={ReviewSeparator}
            onEndReached={loadMore}
            onEndReachedThreshold={0.3}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          />
        </KeyboardPage>
      )}

      {showConfetti ? (
        <Confetti
          count={80}
          origin={{ x: Dimensions.get('window').width / 2, y: 0 }}
          fallSpeed={2500}
          testID="reviews-confetti"
        />
      ) : null}
    </LiquidScreen>
  );
}

const ReviewSeparator = () => <View style={styles.separator} />;

const styles = StyleSheet.create({
  headerSection: {
    gap: semantic.screen.gapSmall,
    marginBottom: semantic.form.gapLarge,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2.5'],
  },
  avgNumber: {
    fontSize: space['8'],
    fontWeight: '700',
  },
  avgScale: {
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
  reviewCount: {
    fontSize: fontSize.sm,
  },
  fieldLabel: {
    fontSize: semantic.form.labelSize,
    fontWeight: '600',
  },
  successText: {
    fontWeight: '700',
    fontSize: fontSize.sm,
  },
  errorText: {
    fontSize: semantic.form.labelSize,
  },
  listContent: {
    paddingBottom: space['5'],
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: space['10'],
  },
  separator: {
    height: space['2.5'],
  },
  footerLoader: {
    paddingVertical: semantic.card.padding,
    alignItems: 'center',
  },
});
