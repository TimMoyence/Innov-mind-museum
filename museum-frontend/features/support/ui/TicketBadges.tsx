import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  priorityColor,
  statusColor,
  ticketPriorityLabel,
  ticketStatusLabel,
} from '@/features/support/ui/ticketHelpers';
import type { components } from '@/shared/api/generated/openapi';
import { semantic } from '@/shared/ui/tokens';

type TicketBadgesProps = Pick<components['schemas']['TicketDTO'], 'status' | 'priority'>;

export const TicketBadges = ({ status, priority }: TicketBadgesProps) => {
  const { t } = useTranslation();
  const badges = [
    { label: ticketStatusLabel(t, status), backgroundColor: statusColor(status) },
    { label: ticketPriorityLabel(t, priority), backgroundColor: priorityColor(priority) },
  ];

  return (
    <View style={styles.row}>
      {badges.map(({ label, backgroundColor }) => (
        <Text key={label} style={[styles.badge, { backgroundColor }]}>
          {label}
        </Text>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: semantic.card.gapSmall,
  },
  badge: {
    paddingHorizontal: semantic.badge.paddingX,
    paddingVertical: semantic.badge.paddingYTight,
    borderRadius: semantic.badge.radius,
    overflow: 'hidden',
    color: semantic.statusBadge.textColor,
    fontSize: semantic.badge.fontSizeSmall,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
});
