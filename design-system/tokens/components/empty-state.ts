import { spacing } from '../spacing.ts';

export const emptyStateTokens = {
  icons: {
    museums: 'business-outline',
    reviews: 'star-outline',
    conversations: 'albums-outline',
  },
  layout: {
    padding: spacing['8'].px,
    gap: spacing['4'].px,
    iconSize: 80,
    titleSize: 18,
    descriptionSize: 14,
  },
} as const;

export type EmptyStateVariant = keyof typeof emptyStateTokens.icons;
