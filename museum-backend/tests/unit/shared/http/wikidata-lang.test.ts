import { isLang } from '@shared/http/wikidata-ids';

describe('isLang', () => {
  it.each(['en', 'EN', 'zh-Hant'])('reconnaît « %s »', (lang) => {
    expect(isLang(lang)).toBe(true);
  });

  it.each(['', 'engl', 'en;DROP', 'en\n', null, 2])('refuse %j', (lang) => {
    expect(isLang(lang)).toBe(false);
  });
});
