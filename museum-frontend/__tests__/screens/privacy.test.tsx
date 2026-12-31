import '../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

const mockAuth = { isAuthenticated: true };
jest.mock('@/features/auth/application/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

import PrivacyScreen from '@/app/(stack)/privacy';

describe('PrivacyScreen', () => {
  it('renders navigation buttons', () => {
    render(<PrivacyScreen />);
    expect(screen.getByRole('button', { name: 'a11y.privacy.open_support' })).toBeTruthy();
  });

  it('renders GDPR rights and quick facts sections', () => {
    render(<PrivacyScreen />);
    expect(screen.getByText('privacy.quick_facts')).toBeTruthy();
    expect(screen.getByText('privacy.gdpr_rights')).toBeTruthy();
  });

  it('gives each section its own identity', () => {
    const complaints = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<PrivacyScreen />);
    expect(complaints).not.toHaveBeenCalled();
    complaints.mockRestore();
  });

  it('leads a signed-in reader to the preferences', () => {
    render(<PrivacyScreen />);
    fireEvent.press(screen.getByLabelText('a11y.settings.preferences'));
    expect(router.push).toHaveBeenCalledWith('/(stack)/preferences');
  });

  it('hides the preferences from a signed-out reader', () => {
    mockAuth.isAuthenticated = false;
    render(<PrivacyScreen />);
    expect(screen.queryByLabelText('a11y.settings.preferences')).toBeNull();
    mockAuth.isAuthenticated = true;
  });
});
