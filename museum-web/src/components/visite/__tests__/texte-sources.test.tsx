import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Sources, Texte } from '@/components/visite/Reponse';

describe('Texte', () => {
  it('coupe les paragraphes et ignore les lignes vides répétées', () => {
    const { container } = render(<Texte text={'Un.\n\n\nDeux.'} />);

    expect([...container.querySelectorAll('p')].map((line) => line.textContent)).toEqual([
      'Un.',
      'Deux.',
    ]);
  });

  it('laisse un astérisque isolé tel quel', () => {
    const { container } = render(<Texte text="5 * 4 et *rien" />);

    expect(container).toHaveTextContent('5 * 4 et *rien');
    expect(container.querySelector('em')).toBeNull();
  });
});

describe('Sources', () => {
  it('n’affiche rien sans source', () => {
    const { container } = render(<Sources sources={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('compte les sources et garde leur adresse', () => {
    render(
      <Sources
        sources={[
          { title: 'Rijksmuseum', url: 'https://www.rijksmuseum.nl/' },
          { title: 'Louvre', url: 'https://www.louvre.fr/' },
        ]}
      />,
    );

    expect(screen.getByText('2 sources')).toBeInTheDocument();
    expect(screen.getByText('Louvre')).toHaveAttribute('href', 'https://www.louvre.fr/');
  });
});
