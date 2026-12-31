import { describe, expect, it } from 'vitest';

import en from '@/dictionaries/en.json';
import fr from '@/dictionaries/fr.json';

describe('SUSPENSION-TEXTE · suspendre un compte coupe son accès tout de suite', () => {
  it.each([
    ['fr', fr.admin.userDetailPage.confirmSuspendBody, /tout de suite/],
    ['en', en.admin.userDetailPage.confirmSuspendBody, /immediately/],
  ])('%s : la fenêtre annonce la déconnexion immédiate, sans délai', (_, text, now) => {
    expect(text).toMatch(now);
    expect(text).not.toMatch(/\d/);
  });
});
