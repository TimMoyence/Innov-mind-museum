import {
  forgetAcceptedPreferences,
  watchSession,
} from '@/features/settings/infrastructure/accountPreference';
import { resetBootstrapProfileGuard } from '@/shared/infrastructure/bootstrapProfile';

describe('watchSession', () => {
  it('reste vraie tant que personne ne se déconnecte', () => {
    const isSameSession = watchSession();

    expect(isSameSession()).toBe(true);
    expect(isSameSession()).toBe(true);
  });

  it.each([
    ['l’oubli des réglages acceptés', forgetAcceptedPreferences],
    ['la garde du profil', resetBootstrapProfileGuard],
  ])('devient fausse pour toujours après %s, et la suivante est vraie', (_label, close) => {
    const former = watchSession();

    close();
    const next = watchSession();

    expect(former()).toBe(false);
    expect(next()).toBe(true);
  });
});
