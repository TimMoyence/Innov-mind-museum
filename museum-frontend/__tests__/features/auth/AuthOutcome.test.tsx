import '../../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { AuthOutcome } from '@/features/auth/ui/AuthOutcome';

describe('AuthOutcome', () => {
  it('shows the outcome and offers its action', () => {
    const onPress = jest.fn();
    render(
      <AuthOutcome
        title="Reset"
        iconName="checkmark-circle"
        isSuccess
        message="Done"
        messageTestID="outcome"
        action={{ label: 'Log in', onPress }}
      />,
    );

    expect(screen.getByRole('header')).toHaveTextContent('Reset');
    expect(screen.getByTestId('outcome')).toHaveTextContent('Done');
    fireEvent.press(screen.getByLabelText('Log in'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('offers nothing to press while waiting', () => {
    render(<AuthOutcome title="Verify" iconName="hourglass" message="Wait" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
