import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { getResolvedLocalesAsync } from '@expo/config-plugins/build/utils/locales';
import plist from '@expo/plist';
import type { ConfigContext } from 'expo/config';

import appConfig from '../app.config';

const ROOT = join(__dirname, '..');
const LANGUAGES = ['en', 'fr', 'es', 'de', 'it', 'ja', 'zh', 'ar'];
const KEYS = [
  'NSCameraUsageDescription',
  'NSFaceIDUsageDescription',
  'NSLocationWhenInUseUsageDescription',
  'NSMicrophoneUsageDescription',
  'NSPhotoLibraryAddUsageDescription',
  'NSPhotoLibraryUsageDescription',
];

const shippedTexts = (language: string): Record<string, string> => {
  const file = join(ROOT, `ios/Musaium/Supporting/${language}.lproj/InfoPlist.strings`);
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => /^(\w+) = "([^"]*)";$/.exec(line))
      .map((match) => [match?.[1], match?.[2]]),
  ) as Record<string, string>;
};

const config = appConfig({ config: {} } as unknown as ConfigContext);

describe("FIN-6 · l'iPhone demande ses accès dans la langue du visiteur", () => {
  it.each(LANGUAGES)('livre les six textes en %s, sans variable non remplacée', (language) => {
    const texts = shippedTexts(language);
    expect(Object.keys(texts).sort()).toEqual(KEYS);
    for (const text of Object.values(texts)) {
      expect(text).toContain('Musaium');
      expect(text).not.toContain('$(');
    }
    if (language !== 'en') {
      const english = shippedTexts('en');
      for (const key of KEYS) expect(texts[key]).not.toBe(english[key]);
    }
  });

  it("garde en anglais les textes d'aujourd'hui, aussi pour une langue absente", () => {
    expect(shippedTexts('en')).toMatchObject({
      NSFaceIDUsageDescription: 'Allow Musaium to use Face ID to unlock the app.',
      NSMicrophoneUsageDescription:
        'Allow Musaium to access your microphone for voice questions about artworks.',
      NSPhotoLibraryUsageDescription: 'Allow Musaium to select artwork photos from your library.',
      NSPhotoLibraryAddUsageDescription: 'Allow Musaium to save images to your photo library.',
    });
    const fallback = plist.parse(
      readFileSync(join(ROOT, 'ios/Musaium/Info.plist'), 'utf8'),
    ) as Record<string, string>;
    expect(fallback).toMatchObject(shippedTexts('en'));
  });

  it("annonce en français, au vouvoiement, que la photo part à l'assistant IA", () => {
    const texts = shippedTexts('fr');
    expect(texts.NSCameraUsageDescription).toMatch(/envoyée à notre assistant IA/);
    expect(Object.values(texts).join(' ')).toMatch(/\bvo(s|tre|us)\b/);
    expect(Object.values(texts).join(' ')).not.toMatch(/\b(tu|ton|ta|tes)\b/i);
  });

  it.each(LANGUAGES)('ne promet pas en %s que la position reste chez Musaium', (language) => {
    expect(shippedTexts(language).NSLocationWhenInUseUsageDescription).not.toMatch(
      /never|third part|jamais|des tiers|nunca|terceros|\bnie\b|Dritte|\bmai\b|con terzi|第三|絶|绝|أبدًا|طرف ثالث/i,
    );
  });

  it('livre les mêmes textes que la configuration, et aucun sur Android', async () => {
    const locales = (config.locales ?? {}) as Record<string, string>;
    expect(Object.keys(locales).sort()).toEqual([...LANGUAGES].sort());
    const ios = await getResolvedLocalesAsync(ROOT, locales, 'ios');
    const android = await getResolvedLocalesAsync(ROOT, locales, 'android');
    for (const language of LANGUAGES) {
      expect(ios.localesMap[language]).toEqual(shippedTexts(language));
      expect(android.localesMap[language]).toEqual({});
    }
  });
});
