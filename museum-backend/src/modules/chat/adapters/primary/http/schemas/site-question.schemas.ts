import { z } from 'zod';

import { SITE_ARTWORK_IDS } from '@modules/chat/useCase/site/site-artworks';
import { textField } from '@shared/validation/text-field';

export const siteQuestionSchema = z.object({
  artwork: z.enum(SITE_ARTWORK_IDS),
  question: textField({ min: 1, max: 2_000 }, { trim: true }).refine(
    (question) => /[\p{L}\p{N}]/u.test(question),
    { message: 'must contain a letter or a digit' },
  ),
  locale: z.enum(['fr', 'en']),
  consent: z.literal(true),
});

export type SiteQuestionBody = z.infer<typeof siteQuestionSchema>;
