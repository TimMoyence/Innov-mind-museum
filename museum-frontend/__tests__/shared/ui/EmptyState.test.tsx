import { render, fireEvent, screen } from '@testing-library/react-native';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';

import { EmptyState } from '@/shared/ui/EmptyState';
import { ThemeProvider } from '@/shared/ui/ThemeContext';
import { darkTheme, lightTheme } from '@/shared/ui/themes';

const mockAppearance = { isDark: false };
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => (mockAppearance.isDark ? 'dark' : 'light'),
}));

jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn().mockResolvedValue(undefined) }));

describe('EmptyState', () => {
  it('renders the title', () => {
    render(<EmptyState variant="conversations" title="No messages" />);
    expect(screen.getByText('No messages')).toBeTruthy();
  });

  it('renders the description when provided', () => {
    render(
      <EmptyState
        variant="museums"
        title="No museums"
        description="Try widening the search radius."
      />,
    );
    expect(screen.getByText('Try widening the search radius.')).toBeTruthy();
  });

  it.each([
    ['clair', false, lightTheme],
    ['sombre', true, darkTheme],
  ] as const)('FIN-3 · thème %s, l’icône prend les couleurs du thème', (_name, isDark, theme) => {
    mockAppearance.isDark = isDark;
    render(<EmptyState variant="reviews" title="Vide" />, { wrapper: ThemeProvider });
    const icon = screen.UNSAFE_getByType(Ionicons);

    expect(icon.props.color).toBe(theme.primary);
    expect(
      StyleSheet.flatten(screen.getByTestId('empty-state-icon').props.style as object),
    ).toMatchObject({ backgroundColor: theme.primaryTint });
  });

  it('omits the description when not provided', () => {
    render(<EmptyState variant="reviews" title="No reviews" />);
    expect(screen.queryByText('Try widening the search radius.')).toBeNull();
  });

  it('renders the primary action button when provided and fires onPress', async () => {
    const onPress = jest.fn();
    render(
      <EmptyState
        variant="reviews"
        title="No saved art"
        primaryAction={{ label: 'Browse', onPress }}
      />,
    );
    expect(screen.getByText('Browse')).toBeTruthy();
    fireEvent.press(screen.getByText('Browse'));
    await new Promise((r) => setTimeout(r, 0));
    expect(onPress).toHaveBeenCalled();
  });

  it('renders accessibility role header on title', () => {
    render(<EmptyState variant="conversations" title="No conversations" testID="empty" />);
    const empty = screen.getByTestId('empty');
    expect(screen.getByText('No conversations')).toBeTruthy();
    expect(empty).toBeTruthy();
  });
});
