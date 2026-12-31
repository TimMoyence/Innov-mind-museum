import { s3ConfigFromEnv } from '@modules/chat/adapters/secondary/storage/s3-config';
import { env } from '@src/config/env';
import { makeS3Config } from 'tests/helpers/chat/s3-config.fixtures';

describe('s3ConfigFromEnv', () => {
  const initial = env.storage.s3;
  const complete = makeS3Config({
    sessionToken: 'session',
    objectKeyPrefix: 'prefix',
    signedUrlTtlSeconds: env.storage.signedUrlTtlSeconds,
    requestTimeoutMs: env.requestTimeoutMs,
  });

  afterEach(() => {
    env.storage.s3 = initial;
  });

  it('gives the full settings, with the read delay and the request timeout', () => {
    env.storage.s3 = complete;

    expect(s3ConfigFromEnv()).toEqual(complete);
  });

  it.each(['endpoint', 'region', 'bucket', 'accessKeyId', 'secretAccessKey'])(
    'gives nothing when %s is missing',
    (field) => {
      env.storage.s3 = { ...complete, [field]: '' };

      expect(s3ConfigFromEnv()).toBeNull();
    },
  );
});
