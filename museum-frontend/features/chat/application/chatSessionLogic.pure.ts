export interface ChatUiEnrichedImage {
  url: string;
  thumbnailUrl: string;
  caption: string;
  rationale?: string | null;
  source: 'wikidata' | 'unsplash' | 'commons' | 'musaium';
  score: number;
  attribution?: string | null;
  license?: string | null;
  pageUrl?: string | null;
}

import type { components } from '@/shared/api/generated/openapi';

import { formatCarnetDate } from '../domain/carnet';

export type CitationSourceType = 'wikidata' | 'web' | 'museum-catalog' | 'commons';

export interface CitationSource {
  url: string;
  type: CitationSourceType;
  title: string;
  quote: string;
  confidence?: number;
}

export interface ChatUiMessageMetadata {
  detectedArtwork?: {
    artworkId?: string;
    title?: string;
    artist?: string;
    museum?: string;
    room?: string;
    confidence?: number;
  };
  recommendations?: string[];
  expertiseSignal?: 'beginner' | 'intermediate' | 'expert';
  deeperContext?: string;
  imageDescription?: string;
  images?: ChatUiEnrichedImage[];
  compareResults?: components['schemas']['CompareResult'];
  sources?: CitationSource[];
}

export interface VoiceClip {
  audioUri?: string;
  audioBlob?: Blob;
}

export interface ChatUiMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  createdAt: string;
  imageRef?: string | null;
  image?: {
    url: string;
    expiresAt: string;
  } | null;
  metadata?: ChatUiMessageMetadata | null;
  transcription?: { text: string } | null;
  sendFailed?: boolean;
  hasFallbackText?: boolean;
  voice?: VoiceClip;
  cached?: boolean;
  suggestions?: string[];
}

const SOURCE_CREDITS: Partial<Record<ChatUiEnrichedImage['source'], string>> = {
  wikidata: 'Wikimedia Commons',
  commons: 'Wikimedia Commons',
  musaium: 'Musaium',
};

export const photoCredit = ({
  attribution,
  license,
  source,
}: Partial<ChatUiEnrichedImage>): string | null =>
  [attribution, license].filter(Boolean).join(' · ') ||
  (source ? (SOURCE_CREDITS[source] ?? null) : null);

export const findLastAssistantMessage = (
  messages: readonly ChatUiMessage[],
): ChatUiMessage | null => {
  for (let i = messages.length - 1; i >= 0; i--) {
    const candidate = messages[i];
    if (candidate?.role === 'assistant') return candidate;
  }
  return null;
};

export const toSpokenText = (markdown: string): string =>
  markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^ {0,3}(?:#{1,6}|>|[-*+]) +/gm, '')
    .replace(/[*_`~]/g, '');

export const sortByTime = (messages: ChatUiMessage[]): ChatUiMessage[] => {
  return [...messages].sort(
    (left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
  );
};

const isEarlier = (one: string, other: string): boolean => Date.parse(one) < Date.parse(other);

export const appendMessage = (
  messages: readonly ChatUiMessage[],
  message: ChatUiMessage,
): ChatUiMessage[] => {
  const last = messages.at(-1);
  const isBackdated = last !== undefined && isEarlier(message.createdAt, last.createdAt);
  return [...messages, isBackdated ? { ...message, createdAt: last.createdAt } : message];
};

export const dateQuestion = (
  messages: readonly ChatUiMessage[],
  questionId: string,
  answeredAt: string,
): ChatUiMessage[] =>
  messages.map((message) =>
    message.id === questionId && isEarlier(answeredAt, message.createdAt)
      ? { ...message, createdAt: answeredAt }
      : message,
  );

const isSameQuestion = (one: ChatUiMessage, other: ChatUiMessage): boolean => {
  const [text, otherText] = [one, other].map((m) => (m.hasFallbackText ? '' : m.text));
  const havePhotos = [one, other].every((m) => Boolean(m.image ?? m.imageRef));
  return one.role === other.role && text === otherText && (text !== '' || havePhotos);
};

const findShown = (messages: readonly ChatUiMessage[], sought: ChatUiMessage): number => {
  const sameId = messages.findIndex(({ id }) => id === sought.id);
  return sameId >= 0 ? sameId : messages.findLastIndex((m) => isSameQuestion(m, sought));
};

const insertBefore = (
  messages: readonly ChatUiMessage[],
  message: ChatUiMessage,
  nextQuestions: readonly ChatUiMessage[],
): ChatUiMessage[] => {
  const index =
    nextQuestions.map((next) => findShown(messages, next)).find((found) => found >= 0) ??
    messages.length;
  const next = messages[index];
  const isPostdated = next !== undefined && isEarlier(next.createdAt, message.createdAt);
  const dated = isPostdated ? { ...message, createdAt: next.createdAt } : message;
  return [...appendMessage(messages.slice(0, index), dated), ...messages.slice(index)];
};

export const keepUnsent = (
  loaded: readonly ChatUiMessage[],
  current: readonly ChatUiMessage[],
  isQueued: (id: string) => boolean,
): ChatUiMessage[] => {
  const unsent = current.filter(({ id, sendFailed }) => sendFailed === true || isQueued(id));
  const last = loaded.at(-1);
  const shown = last?.role === 'user' ? current.filter((m) => isSameQuestion(m, last)) : [];
  const isShownAsFailed = shown.length > 0 && shown.every(({ sendFailed }) => sendFailed);
  return unsent.reduce<ChatUiMessage[]>(
    (messages, message) =>
      insertBefore(
        messages,
        message,
        current
          .slice(current.indexOf(message) + 1)
          .filter((next) => next.role === 'user' && !unsent.includes(next)),
      ),
    sortByTime(isShownAsFailed ? loaded.slice(0, -1) : [...loaded]),
  );
};

export interface ApiMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text?: string | null;
  createdAt: string;
  imageRef?: string | null;
  image?: { url: string; expiresAt: string } | null;
  metadata?: Record<string, unknown> | null;
}

export const mapApiMessageToUiMessage = (apiMsg: ApiMessage): ChatUiMessage => ({
  id: apiMsg.id,
  role: apiMsg.role,
  text: apiMsg.text ?? '',
  createdAt: apiMsg.createdAt,
  imageRef: apiMsg.imageRef,
  image: apiMsg.image ?? null,
  metadata: (apiMsg.metadata ?? null) as ChatUiMessageMetadata | null,
});

export interface VisitSummary {
  museumName: string | null;
  artworks: { title: string; artist?: string; room?: string; imageUrl?: string }[];
  roomsVisited: string[];
  duration: { startedAt: string; endedAt: string; minutes: number };
  messageCount: number;
  expertiseLevel: ChatUiMessageMetadata['expertiseSignal'] | null;
}

export const buildVisitSummary = (
  messages: ChatUiMessage[],
  sessionTitle: string | null,
): VisitSummary => {
  const sorted = sortByTime(messages);
  const artworks: VisitSummary['artworks'] = [];
  const roomSet = new Set<string>();
  let lastExpertise: VisitSummary['expertiseLevel'] = null;
  let askedPhoto: string | undefined;
  let museumName: string | null = null;

  for (const msg of sorted) {
    if (msg.role === 'user') askedPhoto = msg.image?.url;
    if (msg.role !== 'assistant' || !msg.metadata) continue;

    const { detectedArtwork, expertiseSignal, images } = msg.metadata;

    if (detectedArtwork?.title) {
      const { title, artist, room } = detectedArtwork;
      let artwork = artworks.find((other) => other.title === title);
      if (!artwork) {
        artwork = { title };
        artworks.push(artwork);
      }
      artwork.artist ??= artist;
      artwork.room ??= room;
      artwork.imageUrl ??= images?.[0]?.thumbnailUrl ?? images?.[0]?.url ?? askedPhoto;
    }

    if (detectedArtwork?.room) roomSet.add(detectedArtwork.room);
    if (detectedArtwork?.museum && !museumName) museumName = detectedArtwork.museum;
    if (expertiseSignal) lastExpertise = expertiseSignal;
  }

  const startedAt = sorted[0]?.createdAt ?? new Date().toISOString();
  const endedAt = sorted[sorted.length - 1]?.createdAt ?? startedAt;
  const minutes = Math.max(
    0,
    Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60_000),
  );

  return {
    museumName: museumName ?? sessionTitle,
    artworks,
    roomsVisited: [...roomSet],
    duration: { startedAt, endedAt, minutes },
    messageCount: sorted.length,
    expertiseLevel: lastExpertise,
  };
};

export interface VisitCarnetDetail {
  summary: VisitSummary;
  transcript: ChatUiMessage[];
  dateLabel: string | null;
  durationLabel: string;
}

export interface VisitCarnetSessionInput {
  id: string;
  locale?: string | null;
  museumMode?: boolean;
  museumName?: string | null;
  title?: string | null;
  createdAt: string;
  updatedAt: string;
  intent?: 'default' | 'walk' | null;
}

export const buildVisitCarnetDetail = (
  session: VisitCarnetSessionInput,
  messages: ChatUiMessage[],
  locale: string,
): VisitCarnetDetail => {
  const summary = buildVisitSummary(messages, session.title ?? null);
  const transcript = sortByTime(messages);

  const dateLabel = formatCarnetDate(session.updatedAt, locale);

  const durationLabel = String(summary.duration.minutes);

  return { summary, transcript, dateLabel, durationLabel };
};

export interface BuildOptimisticMessageParams {
  text?: string;
  imageUri?: string;
  hasAudio?: boolean;
  id?: string;
  imageFallbackLabel?: string;
  audioFallbackLabel?: string;
}

export const buildOptimisticMessage = (params: BuildOptimisticMessageParams): ChatUiMessage => {
  const trimmed = params.text?.trim() ?? '';
  const fallback = params.hasAudio
    ? (params.audioFallbackLabel ?? 'Voice message')
    : params.imageUri
      ? (params.imageFallbackLabel ?? 'Image sent')
      : '';
  return {
    id: params.id ?? `${String(Date.now())}-user`,
    role: 'user',
    text: trimmed || fallback,
    ...(trimmed ? {} : { hasFallbackText: true }),
    createdAt: new Date().toISOString(),
    image: params.imageUri ? { url: params.imageUri, expiresAt: '' } : null,
  };
};

export const isRenderableAssistantContent = (
  text: string | null | undefined,
  metadata?: ChatUiMessageMetadata | null,
): boolean => {
  if ((text ?? '').trim() !== '') return true;
  if ((metadata?.images?.length ?? 0) > 0) return true;
  if (metadata?.compareResults) return true;
  if ((metadata?.imageDescription ?? '').trim() !== '') return true;
  return false;
};

export const bumpSuccessfulSend = (ref: { current: number }, threshold = 3): boolean => {
  ref.current += 1;
  return ref.current === threshold;
};

export const formatLocation = (
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): string | undefined => {
  if (latitude == null || longitude == null) return undefined;
  return `lat:${String(latitude)},lng:${String(longitude)}`;
};

export type MarkdownLinkAction = 'in-app' | 'system' | 'ignore';

const SYSTEM_SCHEMES = new Set(['mailto:', 'tel:', 'sms:']);

export function decideMarkdownLinkAction(url: string | undefined | null): MarkdownLinkAction {
  if (!url) return 'ignore';
  let protocol: string;
  try {
    protocol = new URL(url).protocol.toLowerCase();
  } catch {
    return 'ignore';
  }
  if (protocol === 'https:') return 'in-app';
  if (SYSTEM_SCHEMES.has(protocol)) return 'system';
  return 'ignore';
}
