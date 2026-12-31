import { z } from 'zod';

import { postMessageSchema } from '@modules/chat/adapters/primary/http/schemas/chat-session.schemas';
import { invalidInput } from '@shared/errors/app.error';
import { isRecord } from '@shared/utils/is-record';
import { formatZodIssues } from '@shared/validation/zod-issue.formatter';

import type { ContentPreference, ReportReason } from '@modules/chat/domain/chat.types';
import type { FeedbackValue } from '@modules/chat/domain/message/messageFeedback.entity';

type RecordValue = Record<string, unknown>;

const optionalString = (payload: RecordValue, key: string): string | undefined => {
  const value = payload[key];
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw invalidInput(`${key} must be a string`);
  }
  return value;
};

const optionalNumber = (payload: RecordValue, key: string): number | undefined => {
  const value = payload[key];
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  throw invalidInput(`${key} must be a number`);
};

interface VisitorContext {
  location?: string;
  museumMode?: boolean;
  guideLevel?: 'beginner' | 'intermediate' | 'expert';
  locale?: string;
  contentPreferences?: ContentPreference[];
  voiceMode?: boolean;
}

export interface PostMessageRequest {
  text?: string;
  image?: string;
  context?: VisitorContext;
}

export interface ListSessionsQuery {
  cursor?: string;
  limit?: number;
}

export interface ReportMessageRequest {
  reason: ReportReason;
  comment?: string;
}

export interface FeedbackMessageRequest {
  value: FeedbackValue;
}

export const parsePostMessageRequest = (payload: unknown): PostMessageRequest => {
  const result = postMessageSchema.safeParse(payload);
  if (!result.success) {
    throw invalidInput(formatZodIssues(result.error.issues));
  }
  return result.data as PostMessageRequest;
};

export const parseListSessionsQuery = (payload: unknown): ListSessionsQuery => {
  if (!isRecord(payload)) {
    throw invalidInput('Query must be an object');
  }

  const cursorRaw = payload.cursor;
  const limitRaw = payload.limit;

  if (cursorRaw !== undefined && typeof cursorRaw !== 'string') {
    throw invalidInput('cursor must be a string');
  }

  if (limitRaw !== undefined && typeof limitRaw !== 'string' && typeof limitRaw !== 'number') {
    throw invalidInput('limit must be a number');
  }

  return {
    cursor: cursorRaw,
    limit:
      limitRaw === undefined || limitRaw === ''
        ? undefined
        : optionalNumber({ limit: limitRaw }, 'limit'),
  };
};

export const parseReportMessageRequest = (payload: unknown): ReportMessageRequest => {
  if (!isRecord(payload)) {
    throw invalidInput('Payload must be an object');
  }

  const reason = payload.reason;
  if (typeof reason !== 'string' || !reason.trim()) {
    throw invalidInput('reason is required');
  }

  const allowedReasons: ReportReason[] = ['offensive', 'inaccurate', 'inappropriate', 'other'];
  if (!allowedReasons.includes(reason as ReportReason)) {
    throw invalidInput('reason must be offensive, inaccurate, inappropriate, or other');
  }

  const comment = optionalString(payload, 'comment');
  if (comment && comment.length > 500) {
    throw invalidInput('comment must be 500 characters or fewer');
  }

  return {
    reason: reason as ReportReason,
    comment,
  };
};

export const parseFeedbackMessageRequest = (payload: unknown): FeedbackMessageRequest => {
  if (!isRecord(payload)) {
    throw invalidInput('Payload must be an object');
  }

  const value = payload.value;
  if (typeof value !== 'string' || !value.trim()) {
    throw invalidInput('value is required');
  }

  const allowedValues: FeedbackValue[] = ['positive', 'negative'];
  if (!allowedValues.includes(value as FeedbackValue)) {
    throw invalidInput('value must be positive or negative');
  }

  return { value: value as FeedbackValue };
};

const ExplanationParamsSchema = z.object({
  id: z.uuid({ message: 'message id must be a UUID' }),
});

export interface ExplanationParams {
  messageId: string;
}

export const parseExplanationParams = (params: unknown): ExplanationParams => {
  const result = ExplanationParamsSchema.safeParse(params);
  if (!result.success) {
    throw invalidInput(formatZodIssues(result.error.issues));
  }
  return { messageId: result.data.id };
};
