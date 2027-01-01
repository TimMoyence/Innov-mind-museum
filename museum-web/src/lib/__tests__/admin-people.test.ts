import { describe, expect, it } from 'vitest';

import { makeAdminPerson } from '@/__tests__/helpers/admin-user.fixture';
import fr from '@/dictionaries/fr.json';
import { audienceReason, personName, questionCount } from '@/lib/admin-people';
import type { AdminPersonDTO } from '@/lib/admin-types';
import { formatTime } from '@/lib/i18n-format';

const dict = fr.admin.people;

const reasonOf = (
  audience: AdminPersonDTO['audience'],
  role: AdminPersonDTO['role'] = 'visitor',
): string => audienceReason(makeAdminPerson({ audience, role }), dict);

describe('admin people wording', () => {
  it('names a guest by number and an account by name', () => {
    expect(personName(makeAdminPerson({ id: 130, guest: true, email: null }), dict)).toBe(
      'Invité 130',
    );
    expect(personName(makeAdminPerson({ firstname: 'Claire', lastname: 'Dubois' }), dict)).toBe(
      'Claire Dubois',
    );
  });

  it.each([
    [0, 'Aucune question'],
    [1, '1 question'],
    [12, '12 questions'],
  ])('counts %i questions', (count, shown) => {
    expect(questionCount(count, dict)).toBe(shown);
  });

  it('says why a person is in a category', () => {
    expect(
      reasonOf({ audience: 'team', reason: { kind: 'role', network: null } }, 'museum_manager'),
    ).toBe('Rôle responsable de musée');
    expect(
      reasonOf({ audience: 'store_tester', reason: { kind: 'network', network: 'Apple' } }),
    ).toBe('Réseau : Apple');
    expect(reasonOf({ audience: 'store_tester', reason: { kind: 'network', network: null } })).toBe(
      'Réseau connu',
    );
    expect(reasonOf({ audience: 'visitor', reason: { kind: 'no_sign', network: null } })).toBe(
      'Aucun signe de test',
    );
  });

  it('shows the time of a question', () => {
    expect(formatTime(new Date(2027, 0, 1, 18, 5), 'fr-FR')).toBe('18:05');
  });
});
