import '../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ProactiveMuseumBanner } from '@/features/chat/ui/ProactiveMuseumBanner';

import { speakAppLanguage } from '../helpers/real-i18n';

const ANOTHER = 'Choisir un autre musée';

const show = (confidence = 0.9) => {
  speakAppLanguage('fr');
  const museum = { id: 7, name: 'Louvre', confidence, coordinates: { lat: 48.86, lng: 2.33 } };
  const actions = { onStart: jest.fn(), onDismiss: jest.fn(), onChooseAnother: jest.fn() };
  render(<ProactiveMuseumBanner museum={museum} {...actions} />);
  return { museum, ...actions };
};

describe('ProactiveMuseumBanner', () => {
  it('names a sure museum', () => {
    show();

    expect(screen.getByText('Vous êtes au Louvre')).toBeTruthy();
    expect(screen.queryByText(ANOTHER)).toBeNull();
  });

  it.each([0.6, 0.8])('offers another museum when it is not sure (%d)', (confidence) => {
    const { onChooseAnother, onStart } = show(confidence);
    expect(screen.getByText('Vous semblez proche du Louvre')).toBeTruthy();
    fireEvent.press(screen.getByText(ANOTHER));

    expect(onChooseAnother).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
  });

  it('starts at the museum or dismisses the card, never both', () => {
    const { museum, onStart, onDismiss } = show();
    fireEvent.press(screen.getByTestId('proactive-museum-banner'));
    expect(onStart.mock.calls).toEqual([[museum]]);
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('proactive-museum-dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});
