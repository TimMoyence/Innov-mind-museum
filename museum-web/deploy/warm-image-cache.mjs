import { readFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';

const SITE = 'http://127.0.0.1:3001';
const AT_ONCE = 2;
const FACADE = encodeURIComponent('/images/visite/');

const museums = Object.keys(
  JSON.parse(readFileSync(new URL('../src/content/facades.json', import.meta.url), 'utf8')),
);
const facade = new RegExp(`${FACADE}(?:${museums.join('|')})\\.webp`);

const textOf = async (path) => {
  const answer = await fetch(SITE + path);
  if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
  return answer.text();
};

const sitemap = async (triesLeft = 60) => {
  try {
    return await textOf('/sitemap.xml');
  } catch (error) {
    if (triesLeft === 0) throw error;
    await setTimeout(500);
    return sitemap(triesLeft - 1);
  }
};

const request = async (address) => {
  const answer = await fetch(SITE + address, { headers: { accept: 'image/avif' } });
  await answer.arrayBuffer();
  const type = answer.headers.get('content-type');
  if (answer.status !== 200 || type !== 'image/avif') {
    throw new Error(`${address}: ${answer.status} ${type}`);
  }
  return answer.headers.get('x-nextjs-cache');
};

const warm = async (address) => {
  await request(address);
  const status = await request(address);
  if (status !== 'HIT') throw new Error(`${address}: second request ${status}`);
};

const pages = [...(await sitemap()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(
  ([, address]) => new URL(address).pathname,
);
const addresses = new Set();
for (const page of pages) {
  for (const [found] of (await textOf(page)).matchAll(/\/_next\/image\?[^"'\s<>\\]+/g)) {
    const address = found.replaceAll('&amp;', '&');
    addresses.add(address);
    if (!facade.test(address)) continue;
    for (const museum of museums) {
      addresses.add(address.replace(facade, `${FACADE}${museum}.webp`));
    }
  }
}
if (addresses.size === 0) throw new Error('no optimized image found on the site');

const waiting = [...addresses];
const work = async () => {
  for (let next = waiting.pop(); next; next = waiting.pop()) await warm(next);
};
await Promise.all(Array.from({ length: AT_ONCE }, work));
console.log(`${addresses.size} optimized images stored from ${pages.length} pages`);
