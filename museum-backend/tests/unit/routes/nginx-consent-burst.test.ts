import { readFileSync } from 'node:fs';

const SITE = readFileSync('deploy/nginx/site.conf.prod', 'utf8');
const [, MUSAIUM = ''] = SITE.split('  server_name musaium.com musaium.fr;\n');
const LOCATIONS = [
  ...MUSAIUM.matchAll(/^ {2}location (?:(=|\^~|~\*|~) )?(\S+) \{\n([\s\S]*?)^ {2}\}/gm),
].map(([, modifier = '', pattern = '', body = '']) => ({ modifier, pattern, body }));

const bodyFor = (path: string) => {
  const [prefix] = LOCATIONS.filter(
    ({ modifier, pattern }) => !modifier.startsWith('~') && path.startsWith(pattern),
  ).sort((a, b) => b.pattern.length - a.pattern.length);
  if (prefix?.modifier === '^~') return prefix.body;
  const regex = LOCATIONS.find(
    ({ modifier, pattern }) =>
      modifier.startsWith('~') &&
      (modifier === '~*' ? path.toLowerCase() : path).search(pattern) >= 0,
  );
  return (regex ?? prefix)?.body ?? '';
};

const FORWARDED_FOR = 'proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;';

describe('ACCORD-NGINX', () => {
  it.each([
    '/api/auth/consent',
    '/api/auth/consent/location_to_llm',
    '/api/auth/me',
    '/api/auth/me/preferences',
    '/api/auth/content-preferences',
    '/api/auth/tts-voice',
    '/api/auth/onboarding-complete',
  ])('ACCORD-NGINX-1 · %s suit la limite générale : la route exige déjà un compte', (path) => {
    const body = bodyFor(path);
    expect(body).toContain('limit_req zone=global burst=60 nodelay;');
    expect(body).toContain('proxy_pass $museum_upstream;');
    expect(body).toContain(FORWARDED_FOR);
  });

  it.each([
    '/api/auth/login',
    '/api/AUTH/login',
    '/API/Auth/Login',
    '/api/auth/register',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/auth/change-password',
    '/api/auth/social-login',
    '/api/auth/account',
    '/api/auth/mexico',
    '/api/auth/consentlogin',
  ])('ACCORD-NGINX-2 · %s garde la limite des connexions, quelle que soit la casse', (path) => {
    const body = bodyFor(path);
    expect(body).toContain('limit_req zone=auth burst=10 nodelay;');
    expect(body).toContain('proxy_pass $museum_upstream;');
    expect(body).toContain(FORWARDED_FOR);
  });

  it('ACCORD-NGINX-1 · la copie du dépôt garde la route /p/ du portfolio, présente en production', () => {
    expect(SITE).toContain('  location ^~ /p/ {\n    proxy_pass http://portfolio-api:3000;\n  }\n');
  });
});
