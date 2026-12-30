import { StyleSheet } from 'react-native';

import { semantic, space, fontSize, lineHeightPx } from '@/shared/ui/tokens';

export const authStyles = StyleSheet.create({
  screen: {
    paddingHorizontal: semantic.screen.padding,
    paddingBottom: semantic.card.paddingLarge,
    gap: semantic.screen.gapSmall,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  panel: {
    paddingHorizontal: semantic.card.paddingLarge,
    paddingVertical: semantic.card.paddingLarge,
    gap: semantic.form.gapLarge,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['4'],
  },
  headerText: {
    flex: 1,
    alignItems: 'flex-start',
    gap: space['1'],
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    textAlign: 'auto',
  },
  subtitle: {
    fontSize: fontSize.sm,
    textAlign: 'auto',
    lineHeight: lineHeightPx['21'],
  },
  form: {
    gap: semantic.form.gap,
  },
  infoText: {
    fontWeight: '600',
    fontSize: semantic.form.labelSize,
    marginBottom: space['1.5'],
  },
  forgotPasswordButton: {
    alignSelf: 'flex-end',
    marginTop: space['1'],
  },
  forgotPasswordText: {
    fontSize: semantic.form.labelSize,
    fontWeight: '600',
  },
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2.5'],
    marginVertical: space['1'],
  },
  separatorLine: {
    flex: 1,
    height: semantic.list.separatorWidth,
  },
  separatorText: {
    fontSize: semantic.form.labelSize,
    fontWeight: '500',
  },
  appleButton: {
    height: semantic.button.heightApple,
    width: '100%',
  },
  legalText: {
    fontSize: semantic.section.labelSize,
    textAlign: 'center',
    lineHeight: lineHeightPx['18'],
    marginTop: space['1'],
  },
  faceIdButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['2'],
    borderRadius: semantic.button.radius,
    paddingVertical: semantic.button.paddingYCompact,
    marginBottom: space['1'],
  },
  faceIdButtonDisabled: {
    opacity: 0.6,
  },
  faceIdButtonIcon: {
    marginEnd: 0,
  },
  faceIdButtonLabel: {
    fontWeight: '700',
    fontSize: fontSize['base-'],
  },
  gated: {
    opacity: 0.5,
  },
  open: {
    opacity: 1,
  },
});
