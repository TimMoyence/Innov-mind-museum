import { env } from '@src/config/env';

import type { S3ImageStorageConfig } from './s3-operations';

export function s3ConfigFromEnv(): S3ImageStorageConfig | null {
  const s3 = env.storage.s3;
  if (!s3?.endpoint || !s3.region || !s3.bucket || !s3.accessKeyId || !s3.secretAccessKey) {
    return null;
  }
  return {
    endpoint: s3.endpoint,
    region: s3.region,
    bucket: s3.bucket,
    accessKeyId: s3.accessKeyId,
    secretAccessKey: s3.secretAccessKey,
    signedUrlTtlSeconds: env.storage.signedUrlTtlSeconds,
    publicBaseUrl: s3.publicBaseUrl,
    sessionToken: s3.sessionToken,
    objectKeyPrefix: s3.objectKeyPrefix,
    requestTimeoutMs: env.requestTimeoutMs,
  };
}
