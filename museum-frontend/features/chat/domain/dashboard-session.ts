import { formatAppDate } from '../../../shared/lib/formatDate';

import type { SessionListItemDTO } from './contracts';

export interface DashboardSessionCard {
  id: string;
  title: string | null;
  subtitle: string | null;
  timeLabel: string | null;
  messageCount: number;
}

const TITLE_MAX_LENGTH = 90;
const PHOTO_WITHOUT_TEXT = '[Image message]';

const titleOf = ({ title, lastArtworkTitle, preview }: SessionListItemDTO): string | null => {
  const words = preview?.text?.trim();
  const found = [title, lastArtworkTitle, words === PHOTO_WITHOUT_TEXT ? null : words].find(
    (text) => !!text,
  );
  if (!found) return null;
  return found.length > TITLE_MAX_LENGTH ? `${found.slice(0, TITLE_MAX_LENGTH - 3)}...` : found;
};

export const mapSessionsToDashboardCards = (
  sessions: SessionListItemDTO[],
  locale: string,
): DashboardSessionCard[] =>
  sessions.map((session) => {
    const title = titleOf(session);
    return {
      id: session.id,
      title,
      subtitle: session.museumName && session.museumName !== title ? session.museumName : null,
      timeLabel: formatAppDate(session.preview?.createdAt ?? session.updatedAt, locale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      messageCount: session.messageCount,
    };
  });
