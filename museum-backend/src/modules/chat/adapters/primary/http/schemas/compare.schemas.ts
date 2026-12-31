import { z } from 'zod';

const WIKIDATA_QID_REGEX = /^Q[1-9]\d*$/;

const MAX_MUSEUM_QIDS = 20;

const DEFAULT_TOP_K = 5;

export const compareRequestSchema = z.object({
  sessionId: z.uuid(),
  topK: z.coerce.number().int().min(1).max(10).optional().default(DEFAULT_TOP_K),
  locale: z.enum(['fr', 'en']).optional(),
  museumQids: z.array(z.string().regex(WIKIDATA_QID_REGEX)).max(MAX_MUSEUM_QIDS).optional(),
});
