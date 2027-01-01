import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import ipaddr from 'ipaddr.js';
import { Agent } from 'undici';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const MAX_REDIRECTS = 5;

const BLOCKED_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata.goog',
  'metadata.azure.com',
  'metadata.packet.net',
  'instance-data',
]);

const IPV4_COMPATIBLE = ipaddr.IPv6.parseCIDR('::/96');

interface Blocked {
  blocked: true;
  reason: string;
  address?: string;
}

export type PublicResponse = Blocked | { blocked: false; response: Response; finalUrl: string };

const isInternal = (address: string): boolean => {
  const ip = ipaddr.process(address);
  return ip.range() !== 'unicast' || (ip instanceof ipaddr.IPv6 && ip.match(IPV4_COMPATIBLE));
};

const resolveHost = async (hostname: string): Promise<string[] | null> => {
  if (isIP(hostname)) return [hostname];
  try {
    return (await lookup(hostname, { all: true })).map(({ address }) => address);
  } catch {
    return null;
  }
};

const publicAddressesOf = async (
  url: URL,
): Promise<Blocked | { blocked: false; addresses: string[] }> => {
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) return { blocked: true, reason: 'disallowed_protocol' };
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTNAMES.has(hostname)) return { blocked: true, reason: 'blocked_hostname' };
  const addresses = await resolveHost(hostname);
  if (!addresses) return { blocked: true, reason: 'dns_resolution_failed' };
  const internal = addresses.find(isInternal);
  return internal === undefined
    ? { blocked: false, addresses }
    : { blocked: true, reason: 'private_ip', address: internal };
};

const pinnedTo = (addresses: string[]): Agent =>
  new Agent({
    connect: {
      lookup: (_hostname, options, callback) => {
        const verified = addresses.map((address) => ({ address, family: isIP(address) }));
        if (options.all) callback(null, verified);
        else callback(null, verified[0].address, verified[0].family);
      },
    },
  });

const fetchPinned = async (
  url: string,
  addresses: string[],
  init: RequestInit,
): Promise<Response> => {
  const dispatcher = pinnedTo(addresses);
  try {
    return await fetch(url, {
      ...init,
      redirect: 'manual',
      dispatcher: dispatcher as unknown as RequestInit['dispatcher'],
    });
  } finally {
    void dispatcher.close();
  }
};

const drain = async (response: Response): Promise<void> => {
  try {
    await response.body?.cancel();
  } catch {}
};

const abortOf = (signal: AbortSignal | null | undefined): Promise<never> =>
  new Promise((_resolve, reject) => {
    signal?.addEventListener('abort', () => {
      reject(signal.reason instanceof Error ? signal.reason : new Error('AbortError'));
    });
  });

export const fetchPublic = async (rawUrl: string, init: RequestInit): Promise<PublicResponse> => {
  if (!URL.canParse(rawUrl)) return { blocked: true, reason: 'invalid_url' };
  const aborted = abortOf(init.signal);
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const check = await Promise.race([publicAddressesOf(new URL(currentUrl)), aborted]);
    if (check.blocked) {
      return hop === 0 ? check : { ...check, reason: `redirect_${check.reason}` };
    }
    const response = await fetchPinned(currentUrl, check.addresses, init);
    const location = response.headers.get('location');
    if (response.status < 300 || response.status >= 400 || location === null) {
      return { blocked: false, response, finalUrl: currentUrl };
    }
    await drain(response);
    if (!URL.canParse(location, currentUrl)) {
      return { blocked: true, reason: 'invalid_redirect_url' };
    }
    currentUrl = new URL(location, currentUrl).href;
  }
  return { blocked: true, reason: 'too_many_redirects' };
};
