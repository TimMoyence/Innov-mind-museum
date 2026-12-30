import { readFileSync } from 'node:fs';

const SITE = readFileSync('deploy/nginx/site.conf.prod', 'utf8');
const blockOf = (location: string) =>
  SITE.split(/\n {2}(?=location )/).find((block) => block.startsWith(`${location} {`)) ?? '';

describe('ACCORD-NGINX-1', () => {
  it('ACCORD-NGINX-1 · les accords d’un visiteur suivent la limite générale, les connexions gardent la leur', () => {
    const consent = blockOf('location /api/auth/consent');
    expect(consent).toContain('limit_req zone=global burst=60 nodelay;');
    expect(consent).toContain('proxy_pass $museum_upstream;');
    expect(consent).toContain('proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;');
    expect(blockOf('location /api/auth/')).toContain('limit_req zone=auth burst=10 nodelay;');
  });

  it('ACCORD-NGINX-1 · la copie du dépôt garde la route /p/ du portfolio, présente en production', () => {
    expect(blockOf('location ^~ /p/')).toContain('proxy_pass http://portfolio-api:3000;');
  });
});
