import { httpRequest } from '@/shared/api/httpRequest';
import { createAppError } from '@/shared/types/AppError';

import type { PostMessageResponseDTO } from '../../domain/contracts';
import { isPostMessageResponseDTO } from '../../domain/contracts';
import {
  CHAT_BASE,
  MODEL_REPLY_TIMEOUT_MS,
  appendRnFile,
  audioMimeByExtension,
  ensureContract,
  messageContextOf,
  type MessageContext,
} from './_internals';

interface PostAudioMessageParams extends MessageContext {
  sessionId: string;
  audioUri?: string;
  audioBlob?: Blob;
  idempotencyKey?: string;
}

const describeVoice = (audioUri?: string, audioBlob?: Blob): { name: string; type: string } => {
  const fallbackExt = audioBlob?.type.includes('webm') ? 'webm' : 'm4a';
  const name = (audioUri?.split('/').pop() ?? `voice-${String(Date.now())}.${fallbackExt}`).trim();
  const extension = /\.([^.]*)$/.exec(name)?.[1]?.toLowerCase() ?? fallbackExt;
  return { name, type: audioMimeByExtension[extension] ?? 'audio/mp4' };
};

export const postAudioMessage = async (
  params: PostAudioMessageParams,
): Promise<PostMessageResponseDTO> => {
  const { sessionId, audioUri, audioBlob, idempotencyKey } = params;

  if (!audioUri && !audioBlob) {
    throw createAppError({
      kind: 'Contract',
      code: 'audio_missing',
      message: 'audioUri or audioBlob is required',
    });
  }

  const { name, type } = describeVoice(audioUri, audioBlob);

  const formData = new FormData();
  formData.append('context', JSON.stringify(messageContextOf(params)));
  if (audioBlob) {
    formData.append('audio', audioBlob, name);
  } else if (audioUri) {
    appendRnFile(formData, 'audio', { uri: audioUri, name, type });
  }

  const data = await httpRequest<unknown>(`${CHAT_BASE}/sessions/${sessionId}/audio`, {
    method: 'POST',
    body: formData,
    headers: {
      'Content-Type': 'multipart/form-data',
      ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
    },
    timeoutMs: MODEL_REPLY_TIMEOUT_MS,
  });

  return ensureContract(data, isPostMessageResponseDTO, 'post-audio-message');
};

export const synthesizeSpeech = async (messageId: string): Promise<ArrayBuffer | null> => {
  const response: ArrayBuffer | null | undefined = await httpRequest<ArrayBuffer | null>(
    `${CHAT_BASE}/messages/${messageId}/tts`,
    {
      method: 'POST',
      responseType: 'arraybuffer',
      timeoutMs: MODEL_REPLY_TIMEOUT_MS,
    },
  );
  if (!response || response.byteLength === 0) {
    return null;
  }
  return response;
};
