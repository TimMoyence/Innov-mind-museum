import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import '../helpers/test-utils';
import { SheetPage } from '@/features/chat/ui/SheetPage';
import { SwitchRow } from '@/shared/ui/SwitchRow';

describe('SheetPage', () => {
  it('titles its content and keeps the footer in view', () => {
    render(
      <SheetPage title="Vos choix" footer={<Text>Enregistrer</Text>}>
        <Text>Texte envoyé à OpenAI</Text>
      </SheetPage>,
    );

    expect(screen.getByRole('header', { name: 'Vos choix' })).toBeTruthy();
    expect(screen.getByText('Texte envoyé à OpenAI')).toBeTruthy();
    expect(screen.getByText('Enregistrer')).toBeTruthy();
  });
});

describe('SwitchRow badge', () => {
  it('shows the badge without adding it to the name of the switch', () => {
    render(<SwitchRow label="Texte" badge="(obligatoire)" value onChange={jest.fn()} />);

    expect(screen.getByText('Texte (obligatoire)')).toBeTruthy();
    expect(screen.getByRole('switch').props.accessibilityLabel).toBe('Texte');
  });
});
