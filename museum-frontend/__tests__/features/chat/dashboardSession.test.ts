import { mapSessionsToDashboardCards } from '@/features/chat/domain/dashboard-session';
import type { SessionListItemDTO } from '@/features/chat/domain/contracts';

const makeSessionItem = (overrides: Partial<SessionListItemDTO> = {}): SessionListItemDTO => ({
  id: 'session-1',
  locale: 'en-US',
  museumMode: false,
  title: 'Test Session',
  museumName: null,
  createdAt: '2026-03-15T10:00:00.000Z',
  updatedAt: '2026-03-15T10:30:00.000Z',
  intent: 'default',
  messageCount: 5,
  preview: {
    text: 'Last message text',
    createdAt: '2026-03-15T10:30:00.000Z',
    role: 'assistant',
  },
  ...overrides,
});

const mapSessionToDashboardCard = (session: SessionListItemDTO) => {
  const [card] = mapSessionsToDashboardCards([session], 'en-US');
  if (!card) throw new Error('aucune carte pour cette conversation');
  return card;
};

describe('mapSessionToDashboardCard', () => {
  it('maps basic session fields', () => {
    const card = mapSessionToDashboardCard(makeSessionItem());

    expect(card.id).toBe('session-1');
    expect(card.title).toBe('Test Session');
    expect(card.messageCount).toBe(5);
  });

  it('falls back to preview text when title is null', () => {
    const card = mapSessionToDashboardCard(makeSessionItem({ title: null as unknown as string }));

    expect(card.title).toBe('Last message text');
  });

  it('DEC-2026-11-09 · has no title when both title and preview are missing (the screen names it)', () => {
    const card = mapSessionToDashboardCard(
      makeSessionItem({
        title: null as unknown as string,
        preview: null as unknown as SessionListItemDTO['preview'],
      }),
    );

    expect(card.title).toBeNull();
  });

  it('truncates long titles at 90 characters', () => {
    const longTitle = 'A'.repeat(100);
    const card = mapSessionToDashboardCard(makeSessionItem({ title: longTitle }));

    expect(card.title).toBe(`${'A'.repeat(87)}...`);
  });

  it('does not truncate short titles', () => {
    const card = mapSessionToDashboardCard(makeSessionItem({ title: 'Short' }));

    expect(card.title).toBe('Short');
  });

  it('DEC-2026-11-09 · the subtitle is the museum name alone, never the mode or the locale', () => {
    const card = mapSessionToDashboardCard(
      makeSessionItem({ title: 'Chat', museumName: 'Louvre', museumMode: true, locale: 'fr-FR' }),
    );

    expect(card.subtitle).toBe('Louvre');
  });

  it('DEC-2026-11-09 · has no subtitle when the museum is already the title', () => {
    const card = mapSessionToDashboardCard(
      makeSessionItem({ title: 'Louvre', museumName: 'Louvre' }),
    );

    expect(card.subtitle).toBeNull();
  });

  it('uses preview.createdAt for timeLabel when available', () => {
    const fromPreview = mapSessionToDashboardCard(makeSessionItem({ updatedAt: 'not-a-date' }));

    expect(fromPreview.timeLabel).not.toBeNull();
  });

  it('falls back to updatedAt when preview is missing', () => {
    const card = mapSessionToDashboardCard(
      makeSessionItem({ preview: null as unknown as SessionListItemDTO['preview'] }),
    );

    expect(card.timeLabel).not.toBeNull();
  });

  it('AUDIT-2026-11-09 · has no timeLabel for an unreadable date', () => {
    const card = mapSessionToDashboardCard(
      makeSessionItem({
        preview: null as unknown as SessionListItemDTO['preview'],
        updatedAt: 'not-a-date',
      }),
    );

    expect(card.timeLabel).toBeNull();
  });
});

describe('mapSessionsToDashboardCards', () => {
  it('maps an array of sessions', () => {
    const sessions = [makeSessionItem({ id: 'a' }), makeSessionItem({ id: 'b' })];
    const cards = mapSessionsToDashboardCards(sessions, 'en-US');

    expect(cards.length).toBe(2);
    expect(cards[0]?.id).toBe('a');
    expect(cards[1]?.id).toBe('b');
  });

  it('returns empty array for empty input', () => {
    const cards = mapSessionsToDashboardCards([], 'en-US');
    expect(cards.length).toBe(0);
  });
});
