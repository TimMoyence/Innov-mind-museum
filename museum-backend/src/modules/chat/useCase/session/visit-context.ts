import { sanitizePromptInput } from '@shared/validation/input';

import type {
  ChatAssistantMetadata,
  VisitContext,
  VisitedArtwork,
} from '@modules/chat/domain/chat.types';
import type { ChatSession } from '@modules/chat/domain/session/chatSession.entity';

export const emptyContext = (): VisitContext => ({
  museumConfidence: 0,
  artworksDiscussed: [],
  roomsVisited: [],
  detectedExpertise: 'beginner',
  expertiseSignals: 0,
  lastUpdated: new Date().toISOString(),
});

const recordMuseum = (ctx: VisitContext, museum: string): void => {
  if (ctx.museumName?.toLowerCase() === museum.toLowerCase()) {
    ctx.museumConfidence = Math.min(1, ctx.museumConfidence + 0.3);
    return;
  }
  ctx.museumName = museum;
  ctx.museumConfidence = 0.3;
  ctx.museumDescription = undefined;
};

export const updateVisitContext = (
  existing: VisitContext | null | undefined,
  metadata: ChatAssistantMetadata,
  messageId: string,
): VisitContext => {
  const ctx: VisitContext = existing
    ? {
        ...existing,
        artworksDiscussed: [...existing.artworksDiscussed],
        roomsVisited: [...existing.roomsVisited],
      }
    : emptyContext();

  const artwork = metadata.detectedArtwork;
  if (artwork?.title) {
    const entry: VisitedArtwork = {
      title: artwork.title,
      artist: artwork.artist,
      room: artwork.room,
      messageId,
      discussedAt: new Date().toISOString(),
    };
    ctx.artworksDiscussed.push(entry);

    if (artwork.room && !ctx.roomsVisited.includes(artwork.room)) {
      ctx.roomsVisited.push(artwork.room);
    }

    if (artwork.museum) recordMuseum(ctx, artwork.museum);
  }

  if (metadata.expertiseSignal) {
    ctx.expertiseSignals += 1;
    if (ctx.expertiseSignals >= 3) {
      ctx.detectedExpertise = metadata.expertiseSignal;
    }
  }

  ctx.lastUpdated = new Date().toISOString();
  return ctx;
};

export const deriveSessionTitle = (
  session: ChatSession,
  metadata: ChatAssistantMetadata,
  visitContext: VisitContext,
): string | null => {
  if (session.title) {
    return null;
  }

  if (session.museumMode && visitContext.museumName && visitContext.museumConfidence >= 0.5) {
    return visitContext.museumName.slice(0, 256);
  }

  const artwork = metadata.detectedArtwork;
  if (artwork?.title) {
    const parts = [artwork.title];
    if (artwork.artist) parts.push(`— ${artwork.artist}`);
    return parts.join(' ').slice(0, 256);
  }

  if (visitContext.museumName && visitContext.museumConfidence >= 0.5) {
    return visitContext.museumName.slice(0, 256);
  }

  return null;
};

const MAX_MUSEUM_DESCRIPTION_CHARS = 600;

const MAX_VISIT_CONTEXT_BLOCK_CHARS = 1600;

const museumLines = (ctx: VisitContext): string[] => {
  const description = sanitizePromptInput(
    ctx.museumDescription ?? '',
    MAX_MUSEUM_DESCRIPTION_CHARS,
  );
  return [
    ctx.museumName && `Museum: ${sanitizePromptInput(ctx.museumName)}`,
    ctx.museumAddress && `Address: ${sanitizePromptInput(ctx.museumAddress)}`,
    description && `Museum description: ${description}`,
  ].filter((line): line is string => Boolean(line));
};

const artworkLine = ({ title, artist, room }: VisitedArtwork): string => {
  const parts = [sanitizePromptInput(title)];
  if (artist) parts.push(`by ${sanitizePromptInput(artist)}`);
  if (room) parts.push(`(${sanitizePromptInput(room)})`);
  return `- ${parts.join(' ')}`;
};

export const buildVisitContextPromptBlock = (ctx: VisitContext | null | undefined): string => {
  if (!ctx || (!ctx.museumName && ctx.artworksDiscussed.length === 0)) {
    return '';
  }

  const lines: string[] = [
    '[VISIT CONTEXT]',
    ...museumLines(ctx),
    ...ctx.artworksDiscussed.slice(-5).map(artworkLine),
  ];

  if (ctx.roomsVisited.length) {
    lines.push(
      `Rooms visited: ${ctx.roomsVisited
        .slice(-5)
        .map((r) => sanitizePromptInput(r))
        .join(', ')}`,
    );
  }

  if (ctx.nearbyMuseums && ctx.nearbyMuseums.length > 0) {
    lines.push('Nearby museums:');
    for (const nm of ctx.nearbyMuseums) {
      const distKm = (nm.distance / 1000).toFixed(1);
      lines.push(`- ${sanitizePromptInput(nm.name)} (${distKm}km)`);
    }
  }

  lines.push(`Expertise: ${ctx.detectedExpertise}`);

  return lines.join('\n').slice(0, MAX_VISIT_CONTEXT_BLOCK_CHARS);
};

export interface SessionUpdates {
  title?: string;
  museumName?: string;
  visitContext?: VisitContext;
}

export const computeSessionUpdates = (
  session: ChatSession,
  metadata: ChatAssistantMetadata,
  messageId: string,
): SessionUpdates => {
  const visitContext = updateVisitContext(session.visitContext, metadata, messageId);
  const title = deriveSessionTitle(session, metadata, visitContext);

  const updates: SessionUpdates = { visitContext };

  if (title) {
    updates.title = title;
  }

  if (visitContext.museumName && visitContext.museumConfidence >= 0.5) {
    updates.museumName = visitContext.museumName;
  }

  return updates;
};
