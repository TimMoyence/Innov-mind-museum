import { unlink } from 'node:fs/promises';

import { resolveLocalAudioFilePath } from '@modules/chat/adapters/secondary/storage/audio-storage.stub';
import { resolveLocalImageFilePath } from '@modules/chat/adapters/secondary/storage/image-storage.stub';
import { s3ConfigFromEnv } from '@modules/chat/adapters/secondary/storage/s3-config';
import { parseS3Ref } from '@modules/chat/adapters/secondary/storage/s3-object';
import { deleteObjectsBatch } from '@modules/chat/adapters/secondary/storage/s3-operations';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { env } from '@src/config/env';

import type { S3ImageStorageConfig } from '@modules/chat/adapters/secondary/storage/s3-operations';

export interface ChatMediaPurgeResult {
  deleted: string[];
  failed: { ref: string; reason: string }[];
  skipped: string[];
}

export interface ChatMediaPurger {
  deleteRefs(refs: string[]): Promise<ChatMediaPurgeResult>;
}

export const noopMediaPurger: ChatMediaPurger = {
  deleteRefs: (refs) => {
    return Promise.resolve({
      deleted: [],
      failed: [],
      skipped: [...refs],
    });
  },
};

interface ClassifiedRefs {
  s3Keys: string[];
  localPaths: { ref: string; path: string }[];
  external: string[];
}

function classifyRefs(refs: string[]): ClassifiedRefs {
  const s3Keys: string[] = [];
  const localPaths: { ref: string; path: string }[] = [];
  const external: string[] = [];

  for (const ref of refs) {
    if (!ref || ref.length === 0) continue;

    const s3Object = parseS3Ref(ref);
    if (s3Object) {
      s3Keys.push(s3Object.key);
      continue;
    }
    const localImage = resolveLocalImageFilePath(ref);
    if (localImage) {
      localPaths.push({ ref, path: localImage });
      continue;
    }
    const localAudio = resolveLocalAudioFilePath(ref);
    if (localAudio) {
      localPaths.push({ ref, path: localAudio });
      continue;
    }

    external.push(ref);
  }

  return { s3Keys, localPaths, external };
}

const S3_DELETE_BATCH_SIZE = 1000;

export function buildChatMediaPurgerFromEnv(): ChatMediaPurger {
  if (env.storage.driver === 's3') {
    const config = s3ConfigFromEnv();
    if (!config) {
      logger.warn('chat_media_purger_s3_misconfigured', {
        message: 'OBJECT_STORAGE_DRIVER=s3 but S3 settings incomplete — falling back to noop',
      });
      return noopMediaPurger;
    }
    return new S3ChatMediaPurger(config);
  }
  return new LocalChatMediaPurger();
}

export class S3ChatMediaPurger implements ChatMediaPurger {
  constructor(
    private readonly config: S3ImageStorageConfig,
    private readonly batchDeleter: (
      config: S3ImageStorageConfig,
      keys: string[],
    ) => Promise<void> = deleteObjectsBatch,
  ) {}

  async deleteRefs(refs: string[]): Promise<ChatMediaPurgeResult> {
    const { s3Keys, localPaths, external } = classifyRefs(refs);
    const failed: { ref: string; reason: string }[] = [];
    const deleted: string[] = [];

    for (let i = 0; i < s3Keys.length; i += S3_DELETE_BATCH_SIZE) {
      const batch = s3Keys.slice(i, i + S3_DELETE_BATCH_SIZE);
      try {
        await this.batchDeleter(this.config, batch);
        deleted.push(...batch);
      } catch (err) {
        const reason = errorMessage(err);
        for (const key of batch) {
          failed.push({ ref: `s3://${key}`, reason });
        }
      }
    }

    if (localPaths.length > 0) {
      const localPurger = new LocalChatMediaPurger();
      const localResult = await localPurger.deleteRefs(localPaths.map((p) => p.ref));
      deleted.push(...localResult.deleted);
      failed.push(...localResult.failed);
    }

    return { deleted, failed, skipped: external };
  }
}

export class LocalChatMediaPurger implements ChatMediaPurger {
  async deleteRefs(refs: string[]): Promise<ChatMediaPurgeResult> {
    const { localPaths, s3Keys, external } = classifyRefs(refs);
    const deleted: string[] = [];
    const failed: { ref: string; reason: string }[] = [];

    for (const { ref, path } of localPaths) {
      try {
        await unlink(path);
        deleted.push(ref);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === 'ENOENT') {
          deleted.push(ref);
          continue;
        }
        failed.push({
          ref,
          reason: errorMessage(err),
        });
      }
    }

    const skipped = [...external, ...s3Keys.map((k) => `s3://${k}`)];

    return { deleted, failed, skipped };
  }
}

export { classifyRefs };
