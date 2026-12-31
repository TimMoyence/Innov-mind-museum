import type { ChatUiMessage, ChatUiMessageMetadata } from './chatSessionLogic.pure';
import { photoCredit } from './photoCredit';

export interface VisitPoster {
  title: string;
  artist?: string;
  museum?: string;
  question?: string;
  askedAt: string;
  photo?: { url: string; credit?: string };
}

const MAX_QUESTION_LENGTH = 80;
const QUESTION_END = /[?？؟]$/;
const MAX_CREDIT_LENGTH = 180;
const EMAIL_OR_IBAN = /@|\b[a-z]{2}\d{2}(?:[ -]?[a-z0-9]){11}/i;
const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
const LONG_MARK_IN_NUMBER = /(?<=\d)\u30FC(?=\d)/g;
const LONG_NUMBER = /\d(?:[^\p{L}\d]*\d){6,}/gu;
const YEARS_ONLY = /^(?:(?:1\d|20)\d{2}(?:\D+|$))+$/;
const FREE_LICENCE = /public domain|public-domain|\bcc-?0\b/i;

const hasPersonalData = (question: string): boolean => {
  const text = question
    .normalize('NFKC')
    .replace(ARABIC_DIGITS, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(LONG_MARK_IN_NUMBER, '-');
  const numbers = text.match(LONG_NUMBER) ?? [];
  return EMAIL_OR_IBAN.test(text) || numbers.some((number) => !YEARS_ONLY.test(number));
};

const shareableQuestion = ({ text }: ChatUiMessage): string | undefined => {
  const question = text.trim();
  const isShareable =
    question.length <= MAX_QUESTION_LENGTH &&
    QUESTION_END.test(question) &&
    !hasPersonalData(question);
  return isShareable ? question : undefined;
};

const creditedPhoto = ({ images }: ChatUiMessageMetadata): VisitPoster['photo'] => {
  const [photo] = images ?? [];
  if (!photo) return undefined;
  const { license, attribution, source, thumbnailUrl } = photo;
  const isCredited =
    FREE_LICENCE.test(license ?? '') || Boolean(attribution && (license ?? source === 'unsplash'));
  const credit = photoCredit(photo);
  return isCredited && credit && credit.length <= MAX_CREDIT_LENGTH
    ? { url: thumbnailUrl, credit }
    : undefined;
};

const bestPhoto = (
  taken: ChatUiMessage['image'],
  known: VisitPoster['photo'],
  found: VisitPoster['photo'],
): VisitPoster['photo'] => (taken ? { url: taken.url } : (known ?? found));

const nextPoster = (
  known: VisitPoster | undefined,
  { title, artist, museum }: { title: string; artist?: string; museum?: string },
  asked: ChatUiMessage,
  found: VisitPoster['photo'],
): VisitPoster => {
  const question = shareableQuestion(asked);
  return {
    title,
    artist: known?.artist ?? artist,
    museum: known?.museum ?? museum,
    question: question ?? known?.question,
    askedAt: question ? asked.createdAt : (known?.askedAt ?? asked.createdAt),
    photo: bestPhoto(asked.image, known?.photo, found),
  };
};

export const collectPosters = (messages: readonly ChatUiMessage[]): VisitPoster[] => {
  const posters = new Map<string, VisitPoster>();
  let asked: ChatUiMessage | undefined;

  for (const message of messages) {
    if (message.role === 'user' && !message.sendFailed) asked = message;
    const { title, ...artwork } = message.metadata?.detectedArtwork ?? {};
    if (message.role !== 'assistant' || !message.metadata || !title) continue;

    const known = posters.get(title);
    posters.delete(title);
    posters.set(
      title,
      nextPoster(known, { title, ...artwork }, asked ?? message, creditedPhoto(message.metadata)),
    );
  }
  return [...posters.values()].reverse();
};
