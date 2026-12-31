import { normalize } from '../art-topic-guardrail';

import type { ChatAssistantMetadata } from '@modules/chat/domain/chat.types';

export function aggregateOutputText(
  text: string,
  metadata: ChatAssistantMetadata,
  suggestions: readonly string[] = [],
): string {
  if (!normalize(text)) return '';
  const artwork = metadata.detectedArtwork;
  return [
    text,
    metadata.deeperContext,
    metadata.imageDescription,
    artwork?.title,
    artwork?.artist,
    artwork?.museum,
    artwork?.room,
    ...(metadata.recommendations ?? []),
    ...suggestions,
    ...(metadata.suggestedImages ?? []).flatMap((s) => [s.query, s.caption, s.rationale]),
  ]
    .filter(Boolean)
    .join(' ');
}
