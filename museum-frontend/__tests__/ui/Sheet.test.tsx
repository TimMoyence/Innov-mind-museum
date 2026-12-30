import '../helpers/test-utils';
import { ScrollView } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { Sheet, SheetHeader, SheetText, SheetTitle } from '@/shared/ui/Sheet';

const onClose = jest.fn();
const header = (
  <SheetHeader title="Sources" closeLabel="Fermer" onClose={onClose} closeTestID="close" />
);
const idsInList = (testID: string) =>
  screen.UNSAFE_getByType(ScrollView).findAll(({ props }) => props.testID === testID).length;

describe('Sheet', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fermé, il ne montre rien', () => {
    render(
      <Sheet visible={false} onClose={onClose}>
        <SheetText>Texte</SheetText>
      </Sheet>,
    );
    expect(screen.queryByText('Texte')).toBeNull();
  });

  it('sans en-tête fixe, tout le contenu défile', () => {
    render(
      <Sheet visible onClose={onClose}>
        {header}
      </Sheet>,
    );
    expect(idsInList('close')).toBeGreaterThan(0);
  });

  it('un en-tête fixe reste hors de la liste, et sa croix ferme', () => {
    render(
      <Sheet visible onClose={onClose} fixedHeader={header}>
        <SheetText>Texte</SheetText>
      </Sheet>,
    );
    expect(idsInList('close')).toBe(0);
    fireEvent.press(screen.getByLabelText('Fermer'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('le titre est annoncé comme un titre', () => {
    render(<SheetTitle testID="title">Sources</SheetTitle>);
    expect(screen.getByTestId('title').props.accessibilityRole).toBe('header');
  });
});
