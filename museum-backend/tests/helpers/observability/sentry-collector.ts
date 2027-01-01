import { createServer } from 'node:http';
import { gunzipSync } from 'node:zlib';

import * as Sentry from '@sentry/node';

import { initSentry } from '@shared/observability/sentry';
import { env } from '@src/config/env';

import type { AddressInfo } from 'node:net';

export interface SentryCollector {
  envelopes: string[];
  close: () => Promise<void>;
}

export const collectSentry = async (): Promise<SentryCollector> => {
  const envelopes: string[] = [];
  const collector = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const zipped = req.headers['content-encoding'] === 'gzip';
      envelopes.push((zipped ? gunzipSync(body) : body).toString('utf8'));
      res.end('{}');
    });
  });
  await new Promise<void>((resolve) => {
    collector.listen(0, '127.0.0.1', resolve);
  });
  const { port } = collector.address() as AddressInfo;
  jest.replaceProperty(env, 'sentry', {
    dsn: `http://cle@127.0.0.1:${String(port)}/1`,
    environment: 'test',
    release: 'test',
    tracesSampleRate: 0,
    profileSessionSampleRate: 0,
  });
  initSentry();
  return {
    envelopes,
    close: async () => {
      await Sentry.close(1_000);
      await new Promise((resolve) => collector.close(resolve));
    },
  };
};
