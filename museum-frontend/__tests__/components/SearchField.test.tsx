import { fireEvent, render, screen } from '@testing-library/react-native';

import '../helpers/test-utils';
import { SearchField } from '@/shared/ui/SearchField';

describe('SearchField', () => {
  const onChangeText = jest.fn();

  beforeEach(() => {
    onChangeText.mockClear();
    render(
      <SearchField
        value="nymphéas"
        onChangeText={onChangeText}
        placeholder="Chercher"
        label="Rechercher dans le carnet"
      />,
    );
  });

  it('shows its placeholder and current value', () => {
    expect(screen.getByPlaceholderText('Chercher').props.value).toBe('nymphéas');
  });

  it('reports what is typed', () => {
    fireEvent.changeText(screen.getByLabelText('Rechercher dans le carnet'), 'monet');
    expect(onChangeText).toHaveBeenCalledWith('monet');
  });
});
