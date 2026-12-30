import '../../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ChoicePills } from '@/shared/ui/ChoicePills';

describe('ChoicePills', () => {
  it('announces the selected choice and reports the one that is pressed', () => {
    const onSelect = jest.fn();
    render(
      <ChoicePills
        choices={[
          { value: 'low', label: 'Low' },
          { value: 'high', label: 'High', accessibilityLabel: 'High priority' },
        ]}
        selected="low"
        onSelect={onSelect}
      />,
    );

    expect(screen.getByLabelText('Low')).toBeSelected();
    expect(screen.getByLabelText('High priority')).not.toBeSelected();

    fireEvent.press(screen.getByText('High'));
    expect(onSelect).toHaveBeenCalledWith('high');
  });
});
