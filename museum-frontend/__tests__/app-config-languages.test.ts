import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext } from 'expo/config';

import { SUPPORTED_LOCALES } from '@/shared/config/supportedLocales';

import appConfig from '../app.config';

it('FIN-1 · iOS connaît toutes les langues de l’app', () => {
  const { ios } = appConfig({ config: {} } as unknown as ConfigContext);

  expect(ios?.infoPlist?.CFBundleLocalizations).toEqual(SUPPORTED_LOCALES);
});

it('FIN-1 · l’app iPhone compilée déclare les mêmes langues', () => {
  const plist = readFileSync(join(__dirname, '../ios/Musaium/Info.plist'), 'utf8');
  const declared =
    /<key>CFBundleLocalizations<\/key>\s*<array>([^]*?)<\/array>/.exec(plist)?.[1] ?? '';

  expect([...declared.matchAll(/<string>(\w+)<\/string>/g)].map(([, code]) => code)).toEqual(
    SUPPORTED_LOCALES,
  );
});
