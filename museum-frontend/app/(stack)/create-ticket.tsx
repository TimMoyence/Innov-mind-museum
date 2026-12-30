import { useState } from 'react';
import { clampChars, isWithinLimit, TEXT_LIMITS } from '@musaium/shared/validation';
import { Alert, Text } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ticketApi } from '@/features/support/infrastructure/ticketApi';
import { ticketPriorityLabel } from '@/features/support/ui/ticketHelpers';
import type { components } from '@/shared/api/generated/openapi';
import { getErrorMessage } from '@/shared/lib/errors';
import { ChoicePills } from '@/shared/ui/ChoicePills';
import { FormInput } from '@/shared/ui/FormInput';
import { GlassCard } from '@/shared/ui/GlassCard';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';
import { useTheme } from '@/shared/ui/ThemeContext';

type Priority = components['schemas']['TicketDTO']['priority'];

const PRIORITIES: Priority[] = ['low', 'medium', 'high'];

export default function CreateTicketScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();

  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isValid =
    isWithinLimit(subject.trim(), TEXT_LIMITS.ticketSubject) &&
    isWithinLimit(description.trim(), TEXT_LIMITS.ticketDescription);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const response = await ticketApi.createTicket({
        subject: subject.trim(),
        description: description.trim(),
        priority,
      });
      Alert.alert(t('tickets.ticketCreated'));
      router.replace({
        pathname: '/(stack)/ticket-detail',
        params: { ticketId: response.ticket.id },
      });
    } catch (submitError) {
      Alert.alert(t('common.error'), getErrorMessage(submitError));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <LiquidScreen title={t('tickets.createTicket')} scroll>
      <GlassCard>
        <FormInput
          testID="ticket-subject-input"
          label={t('tickets.subject')}
          icon="pricetag-outline"
          placeholder={t('tickets.subjectPlaceholder')}
          editable={!isSubmitting}
          value={subject}
          onChangeText={(text) => {
            setSubject(clampChars(text, TEXT_LIMITS.ticketSubject.max));
          }}
        />
        <FormInput
          testID="ticket-description-input"
          label={t('tickets.description')}
          icon="document-text-outline"
          placeholder={t('tickets.descriptionPlaceholder')}
          multiline
          editable={!isSubmitting}
          value={description}
          onChangeText={(text) => {
            setDescription(clampChars(text, TEXT_LIMITS.ticketDescription.max));
          }}
        />
        <Text style={{ color: theme.textPrimary }}>{t('tickets.priority')}</Text>
        <ChoicePills
          choices={PRIORITIES.map((value) => ({ value, label: ticketPriorityLabel(t, value) }))}
          selected={priority}
          onSelect={setPriority}
        />
      </GlassCard>
      <LiquidButton
        label={t('tickets.submitTicket')}
        loading={isSubmitting}
        disabled={!isValid}
        onPress={handleSubmit}
      />
    </LiquidScreen>
  );
}
