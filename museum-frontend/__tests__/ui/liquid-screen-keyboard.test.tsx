import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';

import { renderPage, setParams } from '../helpers/secondary-pages.setup';
import { androidKeyboardRooms, captureKeyboard } from '../helpers/keyboard';
import ChangeEmailScreen from '@/app/(stack)/change-email';
import ChangePasswordScreen from '@/app/(stack)/change-password';
import CreateTicketScreen from '@/app/(stack)/create-ticket';
import ResetPasswordScreen from '@/app/(stack)/reset-password';
import ReviewsScreen from '@/app/(stack)/reviews';

const FORMS = [
  ["changer d'e-mail", ChangeEmailScreen],
  ['changer de mot de passe', ChangePasswordScreen],
  ['réinitialiser le mot de passe', ResetPasswordScreen],
  ['demander de l’aide', CreateTicketScreen],
] as const;

const usesNativeInsets = () =>
  screen
    .UNSAFE_queryAllByType(ScrollView)
    .some(({ props }) => props.automaticallyAdjustKeyboardInsets === true);

const isReservingRoom = () =>
  screen
    .UNSAFE_queryAllByType(KeyboardAvoidingView)
    .some(({ props }) => props.enabled !== false && props.behavior !== undefined);

const openOnIphone = async (Page: (typeof FORMS)[number][1] | typeof ReviewsScreen) => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const emitKeyboard = captureKeyboard();
  renderPage(Page);
  await emitKeyboard('keyboardWillShow', 500, 300);
};

describe('CLA-1 · le champ en cours de saisie reste visible', () => {
  beforeEach(() => {
    setParams({ token: 'jeton' });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([...FORMS, ['donner son avis', ReviewsScreen] as const])(
    'CLA-1 · Android, %s : la page se réduit puis reprend sa hauteur',
    async (_name, Page) => {
      const rooms = await androidKeyboardRooms(async () => {
        renderPage(Page);
        await waitFor(() => {
          expect(screen.UNSAFE_queryAllByType(KeyboardAvoidingView).length).toBe(1);
        });
      });
      expect(rooms).toEqual({ covered: 292, closed: 0, alreadyResized: 0 });
    },
  );

  it.each(FORMS)('CLA-1 · iPhone, %s : seul l’ajustement natif joue', async (_name, Page) => {
    await openOnIphone(Page);
    expect([usesNativeInsets(), isReservingRoom()]).toEqual([true, false]);
  });

  it('CLA-1 · iPhone, donner son avis : la place du clavier est réservée une seule fois', async () => {
    await openOnIphone(ReviewsScreen);
    expect([usesNativeInsets(), isReservingRoom()]).toEqual([false, true]);
    const pages = screen.UNSAFE_getAllByType(KeyboardAvoidingView);
    expect(pages.length).toBe(1);
    expect(StyleSheet.flatten(pages[0]?.props.style)).toMatchObject({ flex: 1 });
  });
});
