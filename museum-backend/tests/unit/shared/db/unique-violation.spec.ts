import { isUniqueViolation } from '@shared/db/unique-violation';

describe('isUniqueViolation', () => {
  it.each([
    [{ code: '23505' }, true],
    [{ code: '23503' }, false],
    [new Error('panne'), false],
    [null, false],
    [undefined, false],
  ])('%p → %p', (error, expected) => {
    expect(isUniqueViolation(error)).toBe(expected);
  });
});
