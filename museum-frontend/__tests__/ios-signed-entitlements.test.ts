import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import plist from '@expo/plist';
import type { ConfigContext } from 'expo/config';

import appConfig from '../app.config';

const signed = plist.parse(
  readFileSync(join(__dirname, '../ios/Musaium/Musaium.entitlements'), 'utf8'),
) as Record<string, unknown>;

const productionDomains = (): string[] | undefined => {
  const original = process.env.APP_VARIANT;
  process.env.APP_VARIANT = 'production';
  try {
    return appConfig({ config: {} } as unknown as ConfigContext).ios?.associatedDomains;
  } finally {
    if (original === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = original;
  }
};

describe("FIN-3 · l'app signée ouvre les liens de musaium.com", () => {
  it('déclare musaium.com, et lui seul, comme la configuration de production', () => {
    expect(signed['com.apple.developer.associated-domains']).toEqual(['applinks:musaium.com']);
    expect(productionDomains()).toEqual(['applinks:musaium.com']);
  });

  it('garde la connexion Apple', () => {
    expect(signed['com.apple.developer.applesignin']).toEqual(['Default']);
  });
});
