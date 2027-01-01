import type { ConfigContext, ExpoConfig } from 'expo/config';

import appConfig from '../app.config';

const { default: withAudio } = jest.requireActual<{
  default: (config: ExpoConfig, options: unknown) => ExpoConfig;
}>('expo-audio/app.plugin');

const permissionsAfterAudioPlugin = (): string[] => {
  const config = appConfig({ config: {} } as unknown as ConfigContext);
  const entry = config.plugins?.find((plugin) => [plugin].flat()[0] === 'expo-audio');
  const options: unknown = Array.isArray(entry) ? entry[1] : {};
  return withAudio(config, options).android?.permissions ?? [];
};

describe('FIN-8 · Android ne réclame pas un service que Musaium ne lance jamais', () => {
  it('no foreground service permission', () => {
    expect(
      permissionsAfterAudioPlugin().filter((name) => name.includes('FOREGROUND_SERVICE')),
    ).toEqual([]);
  });

  it('keeps the microphone for voice questions', () => {
    expect(permissionsAfterAudioPlugin()).toContain('android.permission.RECORD_AUDIO');
  });

  it('keeps playing in the background on iPhone', () => {
    const { ios } = appConfig({ config: {} } as unknown as ConfigContext);
    expect(ios?.infoPlist?.UIBackgroundModes).toEqual(['audio']);
  });
});
