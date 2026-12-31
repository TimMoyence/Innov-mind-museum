import { sanitizePromptInput } from '@shared/validation/input';

import type { UserMemory } from '@modules/chat/domain/memory/userMemory.entity';

const MAX_PROMPT_BLOCK_LENGTH = 600;

const listLine = (label: string, values: string[]): string[] =>
  values.length === 0
    ? []
    : [
        `${label}: ${values
          .slice(0, 5)
          .map((value) => sanitizePromptInput(value, 50))
          .join(', ')}.`,
      ];

export const buildUserMemoryPromptBlock = (memory: UserMemory | null | undefined): string => {
  if (!memory || memory.sessionCount === 0) {
    return '';
  }

  const lines: string[] = [
    '[USER MEMORY]',
    `Returning visitor (${String(memory.sessionCount)} session${memory.sessionCount === 1 ? '' : 's'}). Expertise: ${sanitizePromptInput(memory.preferredExpertise, 16)}.`,
    ...listLine('Favorite periods', memory.favoritePeriods),
    ...listLine('Favorite artists', memory.favoriteArtists),
    ...listLine('Museums visited', memory.museumsVisited),
    ...listLine('Interests', memory.interests),
  ];

  if (memory.totalArtworksDiscussed > 0) {
    lines.push(`Artworks discussed so far: ${String(memory.totalArtworksDiscussed)}.`);
  }

  if (memory.languagePreference) {
    const sanitized = sanitizePromptInput(memory.languagePreference, 16);
    if (sanitized) lines.push(`User typically converses in: ${sanitized}.`);
  }

  if (memory.sessionDurationP90Minutes != null) {
    const n = Math.max(1, Math.min(240, memory.sessionDurationP90Minutes));
    lines.push(`Typical session length: ~${String(n)} minutes. Pace responses accordingly.`);
  }

  if (memory.summary) {
    lines.push(sanitizePromptInput(memory.summary, 200));
  }

  return lines.join('\n').slice(0, MAX_PROMPT_BLOCK_LENGTH);
};
