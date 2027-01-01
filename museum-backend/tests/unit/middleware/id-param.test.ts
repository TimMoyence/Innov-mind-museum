import { idParam } from '@shared/middleware/idParam';

import type { Request } from 'express';

const read = (id?: string): number => idParam({ params: { id } } as unknown as Request);

describe('idParam', () => {
  it.each([
    ['1', 1],
    ['130', 130],
    ['2147483647', 2_147_483_647],
  ])('lit %s', (written, id) => {
    expect(read(written)).toBe(id);
  });

  it.each([undefined, '', '0', '-1', '+1', '01', '1.0', '1e1', '0x1', '1abc', ' 1', '2147483648'])(
    'refuse %j',
    (written) => {
      expect(() => read(written)).toThrow('Invalid ID');
    },
  );
});
