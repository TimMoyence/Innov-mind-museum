import { generateCode } from '@modules/auth/adapters/secondary/social/social-otc-store';

describe('generateCode', () => {
  it('gives 16 random bytes in URL-safe text, never twice the same', () => {
    const codes = Array.from({ length: 200 }, generateCode);

    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });
});
