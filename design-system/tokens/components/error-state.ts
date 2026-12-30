import { spacing } from '../spacing.ts';

export const errorStateTokens = {
  iconName: 'warning-outline' as const,
  layout: {
    padding: spacing['5'].px,
    gap: spacing['3'].px,
    inlineRadius: 10,
  },
} as const;
