import { Pressable, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import '../../../helpers/test-utils';

jest.mock('@/shared/ui/hooks/useReducedMotion', () => ({ useReducedMotion: () => false }));

import {
  BottomSheetContainer,
  type BottomSheetContainerPhase,
} from '@/features/chat/ui/bottom-sheet-router/BottomSheetContainer';

describe('CHOIX-UNIQUE', () => {
  it('CHOIX-UNIQUE · une feuille qui se ferme ne reçoit plus d’appui', () => {
    const choose = jest.fn();
    const sheet = (phase: BottomSheetContainerPhase) => (
      <BottomSheetContainer
        presentation="sheet"
        enableSwipeDown={false}
        phase={phase}
        onBackdropPress={jest.fn()}
        onHardwareBack={jest.fn()}
      >
        <Pressable onPress={choose}>
          <Text>Comparer</Text>
        </Pressable>
      </BottomSheetContainer>
    );
    render(sheet('open'));
    fireEvent.press(screen.getByText('Comparer'));
    expect(choose).toHaveBeenCalledTimes(1);

    screen.rerender(sheet('closing'));
    fireEvent.press(screen.getByText('Comparer'));
    expect(choose).toHaveBeenCalledTimes(1);
  });
});
