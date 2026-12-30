import { httpRequest } from '@/shared/api/httpRequest';
import { openApiRequest } from '@/shared/api/openapiClient';

import type {
  CreateSessionRequestDTO,
  CreateSessionResponseDTO,
  PostMessageResponseDTO,
} from '../../domain/contracts';
import { isCreateSessionResponseDTO, isPostMessageResponseDTO } from '../../domain/contracts';
import {
  CHAT_BASE,
  MODEL_REPLY_TIMEOUT_MS,
  appendRnFile,
  ensureContract,
  messageContextOf,
  normalizeImageMimeTypeFromExtension,
  type MessageContext,
} from './_internals';

export interface PostMessageParams extends MessageContext {
  sessionId: string;
  text?: string;
  imageUri?: string;
  lowDataMode?: boolean;
  idempotencyKey?: string;
}

export const createSession = async (
  payload: CreateSessionRequestDTO,
): Promise<CreateSessionResponseDTO> => {
  const data = await openApiRequest({
    path: '/api/chat/sessions',
    method: 'post',
    json: payload,
  });

  return ensureContract(data, isCreateSessionResponseDTO, 'create-session');
};

const withPhoto = (imageUri: string, text: string | undefined, context: MessageContext) => {
  const name = imageUri.split('/').pop() ?? 'image.jpg';
  const extension = name.includes('.') ? name.split('.').pop() : undefined;

  const formData = new FormData();
  if (text) formData.append('text', text);
  formData.append('context', JSON.stringify(context));
  appendRnFile(formData, 'image', {
    uri: imageUri,
    name,
    type: normalizeImageMimeTypeFromExtension(extension),
  });
  return formData;
};

export const postMessage = async (params: PostMessageParams): Promise<PostMessageResponseDTO> => {
  const { sessionId, imageUri, lowDataMode, idempotencyKey } = params;
  const text = params.text?.trim();
  const context = messageContextOf(params);

  const headers: Record<string, string> = {};
  if (lowDataMode !== undefined) {
    headers['X-Data-Mode'] = lowDataMode ? 'low' : 'normal';
  }
  if (idempotencyKey !== undefined) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const data = await httpRequest<unknown>(`${CHAT_BASE}/sessions/${sessionId}/messages`, {
    method: 'POST',
    body: imageUri ? withPhoto(imageUri, text, context) : JSON.stringify({ text, context }),
    timeoutMs: MODEL_REPLY_TIMEOUT_MS,
    ...(Object.keys(headers).length > 0 ? { headers } : {}),
  });

  return ensureContract(data, isPostMessageResponseDTO, 'post-message');
};
