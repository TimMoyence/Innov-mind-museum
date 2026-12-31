import { safeDecode } from '@shared/utils/safe-decode';

describe('safeDecode', () => {
  it.each([
    ['caf%C3%A9', 'café'],
    ['', ''],
    ['100%', '100%'],
    ['%E0%A4%A', '%E0%A4%A'],
  ])('%p → %p', (value, expected) => {
    expect(safeDecode(value)).toBe(expected);
  });
});
