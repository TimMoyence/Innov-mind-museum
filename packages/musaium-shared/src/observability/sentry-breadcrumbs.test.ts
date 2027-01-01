import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { scrubEvent } from './sentry-scrubber.ts';

const deps = { hashEmail: () => undefined };

describe('SEN-5 · une erreur part sans jeton, position ni texte cherché', () => {
  it('SEN-5 · le fil des événements est nettoyé', () => {
    const event = {
      breadcrumbs: [
        {
          category: 'navigation',
          data: { from: '/fr/reset-password?token=JETON', to: '/fr/reset-password' },
        },
        { category: 'http', data: { 'http.query': '?lat=48.8606&lon=2.3376&format=json' } },
        { category: 'ui.click', message: 'button' },
      ],
    };

    assert.deepEqual(scrubEvent(event, deps).breadcrumbs, [
      {
        category: 'navigation',
        data: { from: '/fr/reset-password?token=[redacted]', to: '/fr/reset-password' },
      },
      {
        category: 'http',
        data: { 'http.query': '?lat=[redacted]&lon=[redacted]&format=json' },
      },
      { category: 'ui.click', message: 'button' },
    ]);
  });

  it('SEN-5 · l’adresse de la page est nettoyée', () => {
    const event = {
      request: {
        url: 'https://musaium.com/api/x?q=Anselme&search=Anselme&lat=48.8606&lng=2.3376&page=2',
      },
    };

    assert.equal(
      scrubEvent(event, deps).request?.url,
      'https://musaium.com/api/x?q=[redacted]&search=[redacted]&lat=[redacted]&lng=[redacted]&page=2',
    );
  });
});
