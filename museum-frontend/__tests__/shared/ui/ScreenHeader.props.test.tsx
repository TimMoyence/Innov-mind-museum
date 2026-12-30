import '../../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ScreenHeader } from '@/shared/ui/ScreenHeader';

describe('ScreenHeader', () => {
  it('shows the subtitle, the action and its own way back', () => {
    const onBack = jest.fn();
    render(
      <ScreenHeader
        title="Bordeaux"
        subtitle="Assistant IA"
        backLabel="Fermer"
        onBack={onBack}
        action={<Text>Menu</Text>}
      />,
    );

    expect(screen.getByText('Assistant IA')).toBeTruthy();
    expect(screen.getByText('Menu')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Fermer'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('ignores the way back while it is disabled', () => {
    const onBack = jest.fn();
    render(<ScreenHeader title="Bordeaux" onBack={onBack} isBackDisabled />);

    fireEvent.press(screen.getByLabelText('common.back'));
    expect(onBack).not.toHaveBeenCalled();
  });
});
