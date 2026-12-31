'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { clampChars, TEXT_LIMITS } from '@musaium/shared/validation';
import { apiPost } from '@/lib/api';
import { useAdminDict, useAdminLocale } from '@/lib/admin-dictionary';
import { useFetchData } from '@/lib/hooks/useFetchData';
import { ExportCsvButton } from '@/components/admin/ExportCsvButton';
import { Spinner } from '@/components/ui/Spinner';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { Badge } from '@/components/ui/Badge';
import { TICKET_PRIORITY_COLORS, TICKET_STATUS_COLORS } from '@/lib/ticket-colors';
import { useDateLocale, formatDate, type DateLocaleTag } from '@/lib/i18n-format';
import type { TicketDetail, TicketMessage } from '@/lib/admin-types';

const TICKET_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const formatMoment = (d: Date | string, locale: DateLocaleTag): string =>
  formatDate(d, locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const ticketIdIn = (value: string | null): string | undefined => TICKET_ID.exec(value ?? '')?.[0];

function Messages({ messages }: { messages: TicketMessage[] }) {
  const adminDict = useAdminDict();
  const dateLocale = useDateLocale();
  return (
    <div className="mt-6 space-y-4">
      <h3 className="text-sm font-semibold text-text-primary">
        {adminDict.common.messages} ({messages.length})
      </h3>

      {messages.length === 0 && (
        <p className="text-sm text-text-muted">{adminDict.supportPage.noMessages}</p>
      )}

      {messages.map((msg: TicketMessage) => {
        const staff = msg.fromStaff;
        return (
          <div
            key={msg.id}
            className={`rounded-xl p-4 ${staff ? 'bg-primary-50 ml-12' : 'bg-gray-50 mr-12'}`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                  staff ? 'bg-primary-100 text-primary-700' : 'bg-gray-200 text-gray-600'
                }`}
              >
                {msg.senderRole}
              </span>
              <span className="text-xs text-text-muted">
                {formatMoment(msg.createdAt, dateLocale)}
              </span>
            </div>
            <p className="mt-2 text-sm text-text-primary whitespace-pre-wrap">{msg.text}</p>
          </div>
        );
      })}
    </div>
  );
}

interface Draft {
  text: string;
  sending: boolean;
  sent: number;
  error: string | null;
}

const NO_DRAFT: Draft = { text: '', sending: false, sent: 0, error: null };

interface TicketProps {
  ticketId: string;
  draft: Draft;
  onDraft: (change: Partial<Draft>) => void;
}

function Reply({ ticketId, draft, onDraft }: TicketProps) {
  const adminDict = useAdminDict();
  const text = draft.text.trim();

  async function send() {
    onDraft({ sending: true, error: null });
    try {
      await apiPost('/api/support/tickets/' + ticketId + '/messages', { text });
      onDraft({ text: '', sending: false, sent: draft.sent + 1 });
    } catch {
      onDraft({ sending: false, error: adminDict.supportPage.errorSend });
    }
  }

  return (
    <div className="mt-6 rounded-xl border border-primary-100 bg-white p-6">
      <h3 className="text-sm font-semibold text-text-primary">{adminDict.supportPage.reply}</h3>
      <textarea
        value={draft.text}
        readOnly={draft.sending}
        onChange={(e) => {
          onDraft({ text: clampChars(e.target.value, TEXT_LIMITS.ticketMessage.max) });
        }}
        rows={4}
        placeholder={adminDict.supportPage.replyPlaceholder}
        className="mt-3 w-full rounded-lg border border-primary-200 bg-white px-4 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-200 resize-none"
      />
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          disabled={draft.sending || !text}
          onClick={() => void send()}
          className="rounded-lg bg-primary-600 px-5 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
        >
          {draft.sending ? adminDict.supportPage.sending : adminDict.supportPage.send}
        </button>
      </div>
    </div>
  );
}

function Ticket({ ticketId, draft, onDraft }: TicketProps) {
  const adminDict = useAdminDict();
  const locale = useAdminLocale();
  const dateLocale = useDateLocale();
  const {
    data: ticket,
    loading,
    error,
  } = useFetchData<TicketDetail>('/api/support/tickets/' + ticketId, {
    deps: [draft.sent],
    parseData: (raw) => (raw as { ticket: TicketDetail }).ticket,
    errorFallback: adminDict.supportPage.errorLoad,
  });
  const combinedError = error ?? draft.error;

  if (loading && !ticket) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-text-primary">{adminDict.supportAdmin}</h1>
        <div className="mt-12 flex justify-center">
          <Spinner />
        </div>
      </div>
    );
  }

  if (combinedError && !ticket) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-text-primary">{adminDict.supportAdmin}</h1>
        <AlertBanner variant="error" message={combinedError} className="mt-4" />
        <Link
          href={`/${locale}/admin/tickets`}
          className="mt-4 inline-block text-sm font-medium text-primary-600 hover:text-primary-700"
        >
          &larr; {adminDict.supportPage.backToTickets}
        </Link>
      </div>
    );
  }

  if (!ticket) return null;

  return (
    <div>
      <Link
        href={`/${locale}/admin/tickets`}
        className="text-sm font-medium text-primary-600 hover:text-primary-700"
      >
        &larr; {adminDict.supportPage.backToTickets}
      </Link>

      <h1 className="mt-2 text-2xl font-bold text-text-primary">{adminDict.supportAdmin}</h1>

      <AlertBanner variant="error" message={combinedError} className="mt-4" />

      <div className="mt-6 rounded-xl border border-primary-100 bg-white p-6">
        <h2 className="text-lg font-bold text-text-primary">{ticket.subject}</h2>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge className={TICKET_STATUS_COLORS[ticket.status]}>{ticket.status}</Badge>
          <Badge className={TICKET_PRIORITY_COLORS[ticket.priority]}>{ticket.priority}</Badge>
        </div>

        <div className="mt-4 grid gap-2 text-sm text-text-secondary sm:grid-cols-2">
          <p>
            <span className="font-medium text-text-primary">{adminDict.common.userId}:</span>{' '}
            {ticket.userId}
          </p>
          <p>
            <span className="font-medium text-text-primary">
              {adminDict.supportPage.createdAt}:
            </span>{' '}
            {formatMoment(ticket.createdAt, dateLocale)}
          </p>
        </div>

        {ticket.description && (
          <p className="mt-4 text-sm text-text-secondary whitespace-pre-wrap">
            {ticket.description}
          </p>
        )}
      </div>

      <Messages messages={ticket.messages} />

      <Reply ticketId={ticketId} draft={draft} onDraft={onDraft} />
    </div>
  );
}

export default function AdminSupportPage() {
  const adminDict = useAdminDict();
  const locale = useAdminLocale();
  const ticketId = ticketIdIn(useSearchParams().get('ticket'));
  const [drafts, setDrafts] = useState<Partial<Record<string, Draft>>>({});

  if (!ticketId) {
    return (
      <div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <h1 className="text-2xl font-bold text-text-primary">{adminDict.supportAdmin}</h1>
          <ExportCsvButton kind="tickets" />
        </div>
        <div className="mt-8 rounded-xl border border-primary-100 bg-white p-12 text-center text-text-muted">
          <p>{adminDict.supportPage.selectTicket}</p>
          <Link
            href={`/${locale}/admin/tickets`}
            className="mt-4 inline-block rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 transition-colors"
          >
            {adminDict.supportPage.viewTickets}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Ticket
      key={ticketId}
      ticketId={ticketId}
      draft={drafts[ticketId] ?? NO_DRAFT}
      onDraft={(change) => {
        setDrafts((all) => ({ ...all, [ticketId]: { ...NO_DRAFT, ...all[ticketId], ...change } }));
      }}
    />
  );
}
