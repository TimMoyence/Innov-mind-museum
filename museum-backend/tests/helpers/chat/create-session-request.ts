import { createSessionSchema } from '@modules/chat/adapters/primary/http/schemas/chat-session.schemas';
import { invalidInput } from '@shared/errors/app.error';
import { formatZodIssues } from '@shared/validation/zod-issue.formatter';

import type { CreateSessionBody } from '@modules/chat/adapters/primary/http/schemas/chat-session.schemas';

export const parseCreateSessionRequest = (payload: unknown): CreateSessionBody => {
  const result = createSessionSchema.safeParse(payload);
  if (!result.success) throw invalidInput(formatZodIssues(result.error.issues));
  return result.data;
};
