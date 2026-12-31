import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext } from 'expo/config';

import appConfig from '@/app.config';

describe('SAUVEGARDE-1 · réglages natifs de l’app publiée', () => {
  const variant = process.env.APP_VARIANT;

  afterEach(() => {
    if (variant === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = variant;
  });

  it.each(['production', 'preview'])(
    '%s : la sauvegarde Android n’emporte pas les données de l’app',
    (name) => {
      process.env.APP_VARIANT = name;
      expect(appConfig({ config: {} } as ConfigContext).android?.allowBackup).toBe(false);
    },
  );

  it('iOS : l’app publiée ne parle pas au réseau local', () => {
    const plist = readFileSync(join(__dirname, '../../ios/Musaium/Info.plist'), 'utf8');
    expect(/<key>NSAllowsLocalNetworking<\/key>\s*<(true|false)\/>/.exec(plist)?.[1]).toBe('false');
  });
});
