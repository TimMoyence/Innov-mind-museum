import 'react-native-gesture-handler/jestSetup';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Ionicons } from '@expo/vector-icons';

import '@/shared/ui/ErrorBoundary';
import { ChatInput } from '@/features/chat/ui/ChatInput';
import { ErrorState } from '@/shared/ui/ErrorState';
import { ThemeProvider } from '@/shared/ui/ThemeContext';
import '../helpers/test-utils';
import { makeSupportTicketDetail, makeTicketMessage } from '../helpers/factories/support.factories';
import { darkTheme, lightTheme } from '@/shared/ui/themes';

const mockAppearance = { isDark: false };
jest.mock('@/shared/ui/ThemeContext', () =>
  jest.requireActual<Record<string, unknown>>('@/shared/ui/ThemeContext'),
);
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => (mockAppearance.isDark ? 'dark' : 'light'),
}));
jest.mock('@/features/museum/infrastructure/mapLibreBootstrap', () => ({}));
jest.mock('@/shared/observability/sentry-init', () => ({
  initSentry: jest.fn(),
  reactNavigationIntegration: { registerNavigationContainer: jest.fn() },
}));
jest.mock('@tanstack/react-query-persist-client', () => ({
  PersistQueryClientProvider: () => {
    throw new Error('panne');
  },
}));

const mockGetTicketDetail = jest.fn();
jest.mock('@/features/support/infrastructure/ticketApi', () => ({
  ticketApi: { getTicketDetail: () => mockGetTicketDetail() as unknown },
}));
Object.assign(jest.requireMock<Record<string, unknown>>('expo-router'), {
  useLocalSearchParams: () => ({ ticketId: 't1' }),
  useNavigationContainerRef: () => ({}),
  Stack: { Screen: () => null },
});

import TicketDetailScreen from '@/app/(stack)/ticket-detail';
import RootLayout from '@/app/_layout';

const styleOf = (node: { props: { style?: object } }) =>
  StyleSheet.flatten(node.props.style) as { color?: string; backgroundColor?: string };

describe.each([
  ['clair', false, lightTheme],
  ['sombre', true, darkTheme],
] as const)('ERR-1 · thème %s', (_name, isDark, theme) => {
  beforeEach(() => {
    mockAppearance.isDark = isDark;
  });

  it('ERR-1 · erreur aux couleurs du thème', () => {
    render(<ErrorState title="Panne" description="Réessayez" testID="err" />, {
      wrapper: ThemeProvider,
    });

    expect(styleOf(screen.getByText('Panne')).color).toBe(theme.textPrimary);
    expect(styleOf(screen.getByText('Réessayez')).color).toBe(theme.textSecondary);
    expect(styleOf(screen.getByTestId('err')).backgroundColor).toBe(theme.warningBackground);
    expect(screen.UNSAFE_getByType(Ionicons).props.color).toBe(theme.warningText);
  });

  it('LIS-7 · la croix de la photo jointe se lit sur le rouge', () => {
    render(<ChatInput value="" onChangeText={jest.fn()} imageUri="file:///photo.jpg" />, {
      wrapper: ThemeProvider,
    });

    expect(styleOf(screen.getByTestId('composer-remove-photo')).backgroundColor).toBe(theme.error);
    expect(screen.UNSAFE_getByType(Ionicons).props.color).toBe(theme.primaryContrast);
  });

  it("ERR-1 · panne générale de l'app aux couleurs du thème", () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<RootLayout />);
    spy.mockRestore();

    expect(styleOf(screen.getByTestId('crash-screen')).backgroundColor).toBe(theme.pageGradient[0]);
    expect(styleOf(screen.getByText('Something went wrong')).color).toBe(theme.textPrimary);
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
  });

  it("ERR-1 · l'heure d'une réponse du support prend la couleur du texte de sa bulle", async () => {
    mockGetTicketDetail.mockResolvedValue({
      ticket: makeSupportTicketDetail({
        messages: [
          makeTicketMessage({
            text: 'Réponse',
            createdAt: '2026-05-04T10:00:00.000Z',
            fromStaff: true,
          }),
        ],
      }),
    });
    render(<TicketDetailScreen />, { wrapper: ThemeProvider });
    const text = await screen.findByText('Réponse');
    const [, time] = text.parent?.parent?.findAllByType(text.type) ?? [];

    expect(styleOf(text).color).toBe(theme.userBubbleText);
    expect(time && styleOf(time).color).toBe(theme.userBubbleText);
  });
});
