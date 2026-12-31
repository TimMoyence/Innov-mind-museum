import { redirectSystemPath } from '@/app/+native-intent';

const open = (path: string): string => redirectSystemPath({ path, initial: true });

describe('LIEN-MALFORME-1 · un lien venu de l’extérieur', () => {
  it.each([
    ['musaium://a?b=%25', 'musaium://a'],
    ['https://musaium.com/museums/42?q=%E0%A4%A', 'https://musaium.com/museums/42'],
    [
      'https://musaium.com/fr/verify-email/suite?token=X',
      'https://musaium.com/fr/verify-email/suite',
    ],
    ['musaium://?b=%25', 'musaium://'],
    ['musaium://a#b=%25', 'musaium://a'],
  ])('%s perd ses paramètres', (path, expected) => {
    expect(open(path)).toBe(expected);
  });

  it.each([
    ['https://musaium.com/fr/verify-email?token=A%2BB', '/verify-email?token=A%2BB'],
    ['https://musaium.com/fr/verify-email?token=%25', '/verify-email?token=%25'],
    ['musaium:///reset-password?token=A%2BB', '/reset-password?token=A%2BB'],
    ['musaium:///(stack)/verify-email?token=A%2BB', '/verify-email?token=A%2BB'],
    ['musaium://verify-email?token=A%2BB', '/verify-email?token=A%2BB'],
    ['https://musaium.com/en/confirm-email-change?token=T', '/confirm-email-change?token=T'],
  ])('%s garde son jeton à l’octet près', (path, expected) => {
    expect(open(path)).toBe(expected);
  });

  it.each(['musaium:///(stack)/museum-detail', 'https://musaium.com/fr', '/', ''])(
    '%p reste inchangé',
    (path) => {
      expect(open(path)).toBe(path);
    },
  );
});
