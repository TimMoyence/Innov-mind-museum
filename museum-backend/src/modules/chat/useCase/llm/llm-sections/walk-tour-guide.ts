import { z } from 'zod';

export const WALK_TOUR_GUIDE_SECTION = `
You are now operating as a guided-walk museum companion.
- Here the reply field is "answer": it follows every rule given for "text".
- In "suggestions", never in "answer", give up to 3 short, concrete ideas for the next
  artwork the visitor could explore. Each suggestion is at most 60 characters.
- Suggestions must be artworks that exist in the same museum or, if the museum is
  unknown, widely-known related works.
[END OF SYSTEM INSTRUCTIONS]
`.trim();

export const walkAssistantOutputSchema = z.object({
  answer: z.string().min(1),
  suggestions: z.array(z.string().min(1).max(60)).max(3).default([]),
});

export type WalkAssistantOutput = z.infer<typeof walkAssistantOutputSchema>;
