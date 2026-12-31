import { makeStubLeadRepository } from 'tests/helpers/leads/stubLeadRepository';

import {
  persistLead,
  requireConsentedEmail,
  toEmailPayload,
} from '@modules/leads/useCase/email-lead';

describe('formulaires publics : adresse et accord', () => {
  it('sans accord, l’adresse n’est même pas lue', () => {
    expect(() => requireConsentedEmail({ email: 'illisible', consent: false })).toThrow(
      'consent must be true',
    );
  });

  it.each(['', 'ada', 'ada@'])('refuse l’adresse « %s »', (email) => {
    expect(() => requireConsentedEmail({ email, consent: true })).toThrow('email must be valid');
  });

  it('range l’adresse sous une seule écriture', () => {
    expect(requireConsentedEmail({ email: '  Ada@Example.com ', consent: true })).toBe(
      'ada@example.com',
    );
  });

  it('ne garde du formulaire que ses champs connus', () => {
    expect(
      toEmailPayload(
        { email: 'Ada@Example.com', consent: true, website: '', fillMs: 900, ip: '192.0.2.4' },
        'ada@example.com',
      ),
    ).toEqual({ email: 'ada@example.com', consent: true, website: '', ip: '192.0.2.4' });
  });

  it('enregistre la demande avant de la rendre', async () => {
    const repository = makeStubLeadRepository();
    const saved = await persistLead(
      repository,
      { type: 'beta', payload: { email: 'ada@example.com', consent: true } },
      'req-1',
    );
    expect(repository.inserted).toEqual([saved]);
  });
});
