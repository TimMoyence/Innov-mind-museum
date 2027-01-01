import { createServer, type Server } from 'node:http';
import net, { type AddressInfo, type LookupFunction, type NetConnectOpts } from 'node:net';

interface Answer {
  address: string;
  family: number;
}
const dnsAnswers: Answer[][] = [];

jest.mock('node:dns/promises', () => ({
  lookup: (_hostname: string, options?: { all?: boolean }) => {
    const answers = dnsAnswers.length > 1 ? dnsAnswers.shift() : dnsAnswers[0];
    return Promise.resolve(options?.all ? answers : answers?.[0]);
  },
}));
jest.mock('@shared/logger/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('@mozilla/readability', () => ({
  Readability: class {
    parse() {
      return { title: 'Page publique', textContent: 'Un texte public assez long.' };
    }
  },
}));

import { HtmlScraper } from '@modules/knowledge-extraction/adapters/secondary/scraper/html-scraper';

import { DEFAULT_PUBLIC_IP } from 'tests/helpers/network/ssrf-fixtures';

const PUBLIC: Answer = { address: DEFAULT_PUBLIC_IP, family: 4 };
const PRIVATE: Answer = { address: '127.0.0.1', family: 4 };

const plainHttp = (target: string): string =>
  Object.assign(new URL(`https://${target}`), { protocol: 'http:' }).href;

describe('Intrusion · lecture d’une adresse interne', () => {
  let server: Server;
  let port: number;
  let connections: string[];
  let connect: jest.SpyInstance;
  const realConnect = net.connect.bind(net);

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === '/vers-interne') {
        res.writeHead(302, { location: plainHttp('[::]/') }).end();
        return;
      }
      res
        .writeHead(200, { 'content-type': 'text/html', connection: 'close' })
        .end('<html><body><article>Un texte public assez long.</article></body></html>');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    ({ port } = server.address() as AddressInfo);
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    connections = [];
    dnsAnswers.length = 0;
    connect = jest.spyOn(net, 'connect').mockImplementation(((options: NetConnectOpts) => {
      const { host = '', lookup } = options as { host?: string; lookup?: LookupFunction };
      if (!lookup || net.isIP(host)) connections.push(host);
      else {
        lookup(host, { all: true }, (_error, answers) => {
          connections.push(...(answers as Answer[]).map(({ address }) => address));
        });
      }
      return realConnect({ host: '127.0.0.1', port });
    }) as typeof net.connect);
  });

  afterEach(() => {
    connect.mockRestore();
  });

  const scraper = new HtmlScraper({ timeoutMs: 3000, maxContentBytes: 100_000 });

  it.each([
    '[::]/page',
    '[::1]/page',
    '[::127.0.0.1]/page',
    '[::ffff:127.0.0.1]/page',
    '[fe90::1]/page',
    '[fd00::1]/page',
    '[64:ff9b::7f00:1]/page',
    '100.64.0.1/page',
    '169.254.169.254/page',
    '192.168.1.1/page',
    '224.0.0.1/page',
    '2130706433/page',
  ])('ADRESSE-INTERNE-1 · %s est refusée sans connexion', async (host) => {
    expect(await scraper.scrape(plainHttp(host))).toBeNull();
    expect(connections).toEqual([]);
  });

  it('ADRESSE-INTERNE-1 · un nom dont une réponse est interne est refusé', async () => {
    dnsAnswers.push([PUBLIC, PRIVATE]);
    expect(await scraper.scrape(plainHttp('mixte.example/'))).toBeNull();
    expect(connections).toEqual([]);
  });

  it('ADRESSE-INTERNE-1 · une page publique est lue à la seule adresse vérifiée', async () => {
    dnsAnswers.push([PUBLIC], [PRIVATE]);
    const page = await scraper.scrape(plainHttp('change.example/'));
    expect(page?.textContent).toBe('Un texte public assez long.');
    expect(connections).toEqual([PUBLIC.address]);
  });

  it('ADRESSE-INTERNE-1 · un nom à deux adresses publiques garde les deux, l’une peut être en panne', async () => {
    const second: Answer = { address: ['2606', '4700', '', '1111'].join(':'), family: 6 };
    dnsAnswers.push([PUBLIC, second]);
    const page = await scraper.scrape(plainHttp('double.example/'));
    expect(page?.textContent).toBe('Un texte public assez long.');
    expect(connections).toEqual([PUBLIC.address, second.address]);
  });

  it('ADRESSE-INTERNE-1 · une redirection vers une adresse interne est refusée', async () => {
    dnsAnswers.push([PUBLIC]);
    expect(await scraper.scrape(plainHttp('public.example/vers-interne'))).toBeNull();
    expect(connections).toEqual([PUBLIC.address]);
  });
});
