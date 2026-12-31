import { startSpan } from '@shared/observability/sentry';

import { parseS3Ref, saveS3Object } from './s3-object';
import {
  buildS3PresignedReadUrl,
  deleteObjectsBatch,
  type S3ImageStorageConfig,
} from './s3-operations';

import type {
  AudioStorage,
  SaveAudioInput,
  SignedAudioReadUrl,
} from '@modules/chat/domain/ports/audio-storage.port';

const extensionByContentType: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
};

export class S3CompatibleAudioStorage implements AudioStorage {
  constructor(private readonly config: S3ImageStorageConfig) {}

  async save(input: SaveAudioInput): Promise<string> {
    return await startSpan({ name: 'audio.upload.s3', op: 'storage.upload' }, () =>
      saveS3Object(this.config, {
        folders: ['chat-audios'],
        extension: extensionByContentType[input.contentType] ?? 'mp3',
        objectKey: input.objectKey,
        body: input.buffer,
        contentType: input.contentType,
      }),
    );
  }

  getSignedReadUrl(ref: string, ttlSeconds?: number): Promise<SignedAudioReadUrl | null> {
    const parsed = parseS3Ref(ref);
    if (!parsed) return Promise.resolve(null);
    return Promise.resolve(
      buildS3PresignedReadUrl({
        key: parsed.key,
        config: this.config,
        ttlSeconds,
      }),
    );
  }

  async deleteByRef(ref: string): Promise<void> {
    const parsed = parseS3Ref(ref);
    if (!parsed) return;
    await deleteObjectsBatch(this.config, [parsed.key]);
  }
}
