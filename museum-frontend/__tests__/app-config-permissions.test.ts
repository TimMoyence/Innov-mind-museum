import type { ConfigContext } from 'expo/config';

import appConfig from '../app.config';

describe('APP-PHOTO-2 · Android ne réclame pas la lecture du stockage', () => {
  const { android } = appConfig({ config: {} } as unknown as ConfigContext);

  it('blocks what a library declares and the app never uses', () => {
    expect(android?.blockedPermissions).toEqual(
      expect.arrayContaining([
        'android.permission.READ_EXTERNAL_STORAGE',
        'com.google.android.gms.permission.AD_ID',
        'android.permission.SYSTEM_ALERT_WINDOW',
      ]),
    );
  });

  it('keeps the write access the camera needs up to Android 9', () => {
    expect(android?.blockedPermissions).not.toContain('android.permission.WRITE_EXTERNAL_STORAGE');
  });
});
