import type { GuideLevel } from '@/features/settings/runtimeSettings';
import { createAppError } from '@/shared/types/AppError';
import type { ContentPreference } from '@/shared/types/content-preference';

export const CHAT_BASE = '/api/chat';

export const MODEL_REPLY_TIMEOUT_MS = 60_000;

export const audioMimeByExtension: Record<string, string> = {
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  aac: 'audio/aac',
};

export const normalizeImageMimeTypeFromExtension = (extensionRaw = 'jpg'): string => {
  const extension = extensionRaw.toLowerCase();
  return `image/${extension === 'jpg' ? 'jpeg' : extension}`;
};

export interface MessageContext {
  museumMode?: boolean;
  location?: string;
  guideLevel?: GuideLevel;
  locale?: string;
  preClassified?: 'art';
  audioDescriptionMode?: boolean;
  voiceMode?: boolean;
  contentPreferences?: ContentPreference[];
}

export const messageContextOf = ({
  museumMode,
  location,
  guideLevel,
  locale,
  preClassified,
  audioDescriptionMode,
  voiceMode,
  contentPreferences,
}: MessageContext): MessageContext => ({
  museumMode,
  location,
  guideLevel,
  locale,
  preClassified,
  audioDescriptionMode,
  voiceMode,
  contentPreferences,
});

export const ensureContract = <T>(
  payload: unknown,
  validator: (value: unknown) => value is T,
  label: string,
): T => {
  if (!validator(payload)) {
    throw createAppError({
      kind: 'Contract',
      code: 'invalid',
      message: `Invalid ${label} contract`,
      details: { label },
    });
  }

  return payload;
};

export const appendRnFile = (
  formData: FormData,
  field: string,
  file: { uri: string; name: string; type: string },
): void => {
  formData.append(field, file as unknown as Blob);
};
