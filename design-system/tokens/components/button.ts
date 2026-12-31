import { colors } from '../colors.ts';
import { spacing } from '../spacing.ts';

export const buttonTokens = {
  variants: {
    primary: {
      bg: colors.primary[500],
      border: 'transparent',
      text: '#FFFFFF',
    },
    secondary: {
      bg: 'transparent',
      border: colors.primary[500],
      text: colors.primary[500],
    },
    destructive: {
      bg: colors.status.danger.light,
      border: 'transparent',
      text: '#FFFFFF',
    },
  },
  sizes: {
    sm: { paddingV: spacing['2'].px, paddingH: spacing['3'].px, fontSize: 13, radius: 8 },
    md: { paddingV: spacing['3'].px, paddingH: spacing['4'].px, fontSize: 15, radius: 10 },
    lg: { paddingV: spacing['4'].px, paddingH: spacing['5'].px, fontSize: 17, radius: 12 },
  },
} as const;

export type ButtonVariant = keyof typeof buttonTokens.variants;
export type ButtonSize = keyof typeof buttonTokens.sizes;
