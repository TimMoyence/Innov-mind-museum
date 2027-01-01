import { extensionByMime } from '@shared/media/mime-extensions';
import { startSpan } from '@shared/observability/sentry';

import { deleteS3Object, parseS3Ref, saveS3Object } from './s3-object';
import { buildS3PresignedReadUrl, listObjectsByPrefix, deleteObjectsBatch } from './s3-operations';
import { normalizeObjectKey } from './s3-path-utils';

import type { S3ImageStorageConfig } from './s3-operations';
import type {
  ImageStorage,
  LegacyImageKeyFetcher,
  SaveImageInput,
} from '@modules/chat/domain/ports/image-storage.port';

export const isS3ImageRef = (imageRef: string | null | undefined): boolean => {
  return typeof imageRef === 'string' && imageRef.startsWith('s3://');
};

export const buildS3SignedReadUrlFromRef = (params: {
  imageRef: string;
  config: S3ImageStorageConfig;
  ttlSeconds?: number;
  now?: Date;
}): { url: string; expiresAt: string } | null => {
  const parsed = parseS3Ref(params.imageRef);
  if (!parsed) {
    return null;
  }

  return buildS3PresignedReadUrl({
    key: parsed.key,
    config: params.config,
    ttlSeconds: params.ttlSeconds,
    now: params.now,
  });
};

export { buildS3PresignedReadUrl, listObjectsByPrefix, deleteObjectsBatch } from './s3-operations';

export class S3CompatibleImageStorage implements ImageStorage {
  constructor(private readonly config: S3ImageStorageConfig) {}

  async save(input: SaveImageInput): Promise<string> {
    const owner =
      typeof input.userId === 'number' && Number.isFinite(input.userId)
        ? `user-${String(input.userId)}`
        : 'anonymous';
    return await startSpan({ name: 'image.upload.s3', op: 'storage.upload' }, () =>
      saveS3Object(this.config, {
        folders: ['chat-images', owner],
        extension: extensionByMime[input.mimeType] || 'img',
        objectKey: input.objectKey,
        body: Buffer.from(input.base64, 'base64'),
        contentType: input.mimeType,
      }),
    );
  }

  async deleteByRef(ref: string): Promise<void> {
    await deleteS3Object(this.config, ref);
  }

  async deleteByPrefix(
    userId: number | string,
    legacyFetcher?: LegacyImageKeyFetcher,
  ): Promise<void> {
    const normalizedUserId = typeof userId === 'number' ? userId : Number(userId);
    const userSegment = `user-${String(userId)}`;
    const userPathSegment = `/${userSegment}/`;

    const scanPrefix =
      normalizeObjectKey({
        key: 'chat-images',
        objectKeyPrefix: this.config.objectKeyPrefix,
      }) + '/';
    let continuationToken: string | undefined;
    do {
      const { objects, nextToken } = await listObjectsByPrefix(
        this.config,
        scanPrefix,
        continuationToken,
      );
      const userKeys = objects.map((o) => o.key).filter((key) => key.includes(userPathSegment));
      if (userKeys.length > 0) {
        await deleteObjectsBatch(this.config, userKeys);
      }
      continuationToken = nextToken;
    } while (continuationToken);

    if (legacyFetcher && Number.isFinite(normalizedUserId)) {
      const legacyRefs = await legacyFetcher(normalizedUserId);
      const legacyKeys = legacyRefs
        .map((ref) => parseS3Ref(ref)?.key)
        .filter((k): k is string => typeof k === 'string' && k.length > 0);
      const uniqueLegacy = Array.from(new Set(legacyKeys)).filter(
        (k) => !k.includes(`/${userSegment}/`),
      );
      for (let i = 0; i < uniqueLegacy.length; i += 1000) {
        const batch = uniqueLegacy.slice(i, i + 1000);
        if (batch.length > 0) {
          await deleteObjectsBatch(this.config, batch);
        }
      }
    }
  }
}
