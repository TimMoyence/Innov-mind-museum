import type { components } from '@/shared/api/generated/openapi';

export interface CreateSessionRequestDTO {
  userId?: number;
  locale?: string;
  museumMode?: boolean;
  museumId?: number;
  museumName?: string;
  museumAddress?: string;
  coordinates?: { lat: number; lng: number };
  intent?: 'default' | 'walk';
}

type Schemas = components['schemas'];

export type SessionDTO = Schemas['SessionDTO'];

export type CreateSessionResponseDTO = Schemas['CreateSessionResponse'];

export type ChatMessageDTO = Schemas['ChatMessageDTO'];

export type PostMessageResponseDTO = Schemas['PostMessageResponse'];

export type GetSessionResponseDTO = Schemas['GetSessionResponse'];

export type DeleteSessionResponseDTO = Schemas['DeleteSessionResponse'];

export interface ListSessionsRequestDTO {
  cursor?: string;
  limit?: number;
}

export type ListSessionsResponseDTO = Schemas['ListSessionsResponse'];

export type SessionListItemDTO = ListSessionsResponseDTO['sessions'][number];

export type ReportReason = 'offensive' | 'inaccurate' | 'inappropriate' | 'other';

export interface ReportMessageResponseDTO {
  messageId: string;
  reported: boolean;
}

type RecordValue = Record<string, unknown>;

const isRecord = (value: unknown): value is RecordValue => {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

type FieldType = 'string' | 'boolean' | 'number';

const hasFields = (value: unknown, fields: Record<string, FieldType>): value is RecordValue =>
  isRecord(value) && Object.entries(fields).every(([key, type]) => typeof value[key] === type);

const SESSION_FIELDS: Record<string, FieldType> = {
  id: 'string',
  museumMode: 'boolean',
  createdAt: 'string',
  updatedAt: 'string',
};

export const isCreateSessionResponseDTO = (payload: unknown): payload is CreateSessionResponseDTO =>
  isRecord(payload) && hasFields(payload.session, SESSION_FIELDS);

const hasRole = ({ role }: RecordValue): boolean =>
  ['user', 'assistant', 'system'].includes(String(role));

const isAbsentOr = (value: unknown, type: FieldType): boolean =>
  value === undefined || value === null || typeof value === type;

const isPage = (page: unknown): boolean =>
  hasFields(page, { hasMore: 'boolean', limit: 'number' }) &&
  (page.nextCursor === null || typeof page.nextCursor === 'string');

export const isPostMessageResponseDTO = (payload: unknown): payload is PostMessageResponseDTO =>
  hasFields(payload, { sessionId: 'string' }) &&
  isRecord(payload.metadata) &&
  hasFields(payload.message, { id: 'string', text: 'string', createdAt: 'string' }) &&
  payload.message.role === 'assistant' &&
  (payload.transcription === undefined ||
    (hasFields(payload.transcription, { text: 'string', model: 'string' }) &&
      payload.transcription.provider === 'openai'));

const isSessionMessage = (item: unknown): boolean =>
  hasFields(item, { id: 'string', createdAt: 'string' }) &&
  hasRole(item) &&
  (item.image === undefined ||
    item.image === null ||
    hasFields(item.image, { url: 'string', expiresAt: 'string' }));

export const isGetSessionResponseDTO = (payload: unknown): payload is GetSessionResponseDTO =>
  isRecord(payload) &&
  hasFields(payload.session, SESSION_FIELDS) &&
  isPage(payload.page) &&
  Array.isArray(payload.messages) &&
  payload.messages.every(isSessionMessage);

export const isDeleteSessionResponseDTO = (payload: unknown): payload is DeleteSessionResponseDTO =>
  hasFields(payload, { sessionId: 'string', deleted: 'boolean' });

export const isReportMessageResponseDTO = (payload: unknown): payload is ReportMessageResponseDTO =>
  hasFields(payload, { messageId: 'string', reported: 'boolean' });

const isSessionListItem = (session: unknown): boolean =>
  hasFields(session, { ...SESSION_FIELDS, messageCount: 'number' }) &&
  isAbsentOr(session.museumId, 'number') &&
  isAbsentOr(session.lastArtworkTitle, 'string') &&
  (session.preview === undefined ||
    (hasFields(session.preview, { text: 'string', createdAt: 'string' }) &&
      hasRole(session.preview)));

export const isListSessionsResponseDTO = (payload: unknown): payload is ListSessionsResponseDTO =>
  isRecord(payload) &&
  isPage(payload.page) &&
  Array.isArray(payload.sessions) &&
  payload.sessions.every(isSessionListItem);
