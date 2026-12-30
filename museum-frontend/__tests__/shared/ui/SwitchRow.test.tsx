import '../../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SwitchRow } from '@/shared/ui/SwitchRow';

const onChange = jest.fn();

describe('SwitchRow', () => {
  beforeEach(() => {
    onChange.mockClear();
  });

  it('names its switch, says its state and hands over the new value', () => {
    render(<SwitchRow label="Mémoire" hint="Se souvient" value={false} onChange={onChange} />);

    const row = screen.getByRole('switch', { name: 'Mémoire' });
    expect(row.props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByText('Se souvient')).toBeTruthy();
    fireEvent(row, 'valueChange', true);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('is off reach when disabled, and gives way to a spinner when busy', () => {
    render(<SwitchRow label="Mémoire" value onChange={onChange} isDisabled />);
    expect(screen.getByRole('switch').props.accessibilityState).toMatchObject({ disabled: true });

    screen.rerender(<SwitchRow label="Mémoire" value onChange={onChange} isBusy />);
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
