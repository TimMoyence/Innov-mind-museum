import { toCount } from '@shared/db/to-count';

describe('toCount', () => {
  it.each([
    ['12', 12],
    ['0', 0],
    [undefined, 0],
  ])('reads the count %s as %i', (raw, count) => {
    expect(toCount(raw)).toBe(count);
  });
});
