import { randomUUID } from 'node:crypto';

import { nonEmpty } from '@shared/utils/defaults';

import {
  buildS3SignedHeadersForPut,
  deleteObjectsBatch,
  httpPut,
  type S3ImageStorageConfig,
} from './s3-operations';
import { normalizeObjectKey } from './s3-path-utils';

export const parseS3Ref = (ref: string): { key: string } | null => {
  const key = /^s3:\/\/(.+)$/.exec(ref)?.[1];
  return key ? { key } : null;
};

export const deleteS3Object = async (config: S3ImageStorageConfig, ref: string): Promise<void> => {
  const parsed = parseS3Ref(ref);
  if (parsed) await deleteObjectsBatch(config, [parsed.key]);
};

export async function saveS3Object(
  config: S3ImageStorageConfig,
  object: {
    folders: string[];
    extension: string;
    objectKey?: string;
    body: Buffer;
    contentType: string;
  },
): Promise<string> {
  const { body, contentType } = object;
  const now = new Date();
  const datedKey = [
    ...object.folders,
    String(now.getUTCFullYear()),
    String(now.getUTCMonth() + 1).padStart(2, '0'),
    `${randomUUID()}.${object.extension}`,
  ].join('/');
  const key = normalizeObjectKey({
    key: nonEmpty(object.objectKey) ?? datedKey,
    objectKeyPrefix: config.objectKeyPrefix,
  });
  const { url, headers } = buildS3SignedHeadersForPut({ config, key, body, contentType, now });
  await httpPut({ url, headers, body, timeoutMs: config.requestTimeoutMs });
  return `s3://${key}`;
}
