import { isIPv4, isIPv6 } from 'node:net';

import { AppError } from '@shared/errors/app.error';

const IPV4_MAPPED = /^::ffff:([\d.]+)$/i;
const PREFIX = /^\d{1,3}$/;
const IPV4 = { full: 32, widest: 8, narrowest: 32, offset: 0 };
const MAPPED = { ...IPV4, offset: 96 };
const IPV6 = { full: 128, widest: 32, narrowest: 64, offset: 0 };

const refusal = (code: string, message: string): AppError =>
  new AppError({ message, statusCode: 400, code, inputRejected: true });

export const notPublic = (): AppError => refusal('NETWORK_NOT_PUBLIC', 'Network is not public');

interface Address {
  address: string;
  limits: typeof IPV4;
}

const readAddress = (written: string): Address | null => {
  if (isIPv4(written)) return { address: written, limits: IPV4 };
  const mapped = IPV4_MAPPED.exec(written)?.[1];
  if (mapped) return isIPv4(mapped) ? { address: mapped, limits: MAPPED } : null;
  return isIPv6(written) && !written.includes('%') ? { address: written, limits: IPV6 } : null;
};

const readRange = (raw: unknown): (Address & { bits: number }) | null => {
  if (typeof raw !== 'string') return null;
  const range = raw.trim();
  const slash = range.indexOf('/');
  const found = readAddress(slash < 0 ? range : range.slice(0, slash));
  if (!found || slash < 0) return found && { ...found, bits: found.limits.full };
  const prefix = range.slice(slash + 1);
  const bits = PREFIX.test(prefix) ? Number(prefix) - found.limits.offset : -1;
  return bits >= 0 && bits <= found.limits.full ? { ...found, bits } : null;
};

export const isNetworkRange = (raw: unknown): raw is string => readRange(raw) !== null;

export const parseNetwork = (raw: unknown): string => {
  const range = readRange(raw);
  if (!range) throw refusal('NETWORK_INVALID', 'Invalid network');
  const { address, limits, bits } = range;
  if (bits < limits.widest) throw refusal('NETWORK_TOO_WIDE', 'Network too wide');
  return `${address}/${String(Math.min(bits, limits.narrowest))}`;
};
