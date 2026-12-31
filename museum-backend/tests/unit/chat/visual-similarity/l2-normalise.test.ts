import { l2Normalise } from '@modules/chat/adapters/secondary/embeddings/l2-normalise';

describe('l2Normalise', () => {
  it('ramène un vecteur à la longueur 1 sans changer sa direction', () => {
    const [x, y] = l2Normalise([3, 4]);
    expect(x).toBeCloseTo(0.6);
    expect(y).toBeCloseTo(0.8);
  });

  it('laisse un vecteur nul à zéro au lieu de diviser par zéro', () => {
    expect([...l2Normalise([0, 0, 0])]).toEqual([0, 0, 0]);
    expect(l2Normalise([])).toHaveLength(0);
  });
});
