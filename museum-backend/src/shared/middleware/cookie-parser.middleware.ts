import { safeDecode } from '@shared/utils/safe-decode';

import type { NextFunction, Request, Response } from 'express';

const REFUSED_NAMES = new Set(['', '__proto__', 'constructor', 'prototype']);

const unquote = (value: string): string =>
  value.length >= 2 && value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value;

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out = new Map<string, string>();
  if (!header) return Object.setPrototypeOf({}, null) as Record<string, string>;

  for (const pair of header.split(';')) {
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    const name = pair.slice(0, eq).trim();
    if (REFUSED_NAMES.has(name) || out.has(name)) continue;
    out.set(name, safeDecode(unquote(pair.slice(eq + 1).trim())));
  }
  return Object.setPrototypeOf(Object.fromEntries(out), null) as Record<string, string>;
}

export function cookieParserMiddleware(req: Request, _res: Response, next: NextFunction): void {
  req.cookies = parseCookieHeader(req.headers.cookie);
  next();
}
