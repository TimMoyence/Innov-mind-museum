import '../../../helpers/test-utils';
import { render, screen } from '@testing-library/react-native';

import { ArtworkCard } from '@/features/chat/ui/ArtworkCard';

describe('Ligne de lieu — la salle s’affiche même sans musée', () => {
  it('DEC-2026-11-09 · la carte « œuvre détectée » montre « Salle 711 »', () => {
    render(<ArtworkCard title="La Joconde" room="Salle 711" />);

    expect(screen.getByText('Salle 711')).toBeTruthy();
  });

  it('DEC-2026-11-09 · musée et salle connus se lisent « Louvre — Salle 711 »', () => {
    render(<ArtworkCard title="La Joconde" museum="Louvre" room="Salle 711" />);

    expect(screen.getByText('Louvre — Salle 711')).toBeTruthy();
  });
});
