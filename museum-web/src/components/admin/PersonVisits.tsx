'use client';

import { useState } from 'react';

import { AdminPagination } from '@/components/admin/AdminPagination';
import { LoadState } from '@/components/admin/LoadState';
import { useAdminDict } from '@/lib/admin-dictionary';
import { adminListUrl } from '@/lib/admin-list-url';
import { questionCount } from '@/lib/admin-people';
import type { AdminVisitDTO } from '@/lib/admin-types';
import { useExistingPage, useFetchData } from '@/lib/hooks/useFetchData';
import { formatUnbrokenDate, formatTime, useDateLocale } from '@/lib/i18n-format';

function VisitCard({ visit }: { visit: AdminVisitDTO }) {
  const dict = useAdminDict().people;
  const dateLocale = useDateLocale();
  return (
    <article className="mt-8">
      <h2 className="text-lg font-semibold text-text-primary">
        {`${visit.museumName ?? dict.noMuseum}, ${formatUnbrokenDate(visit.lastQuestionAt, dateLocale)}`}
      </h2>
      {visit.title !== null && <p className="text-sm text-text-secondary">{visit.title}</p>}
      {visit.asked === null ? (
        <p className="mt-1 text-sm text-text-secondary">{questionCount(visit.questions, dict)}</p>
      ) : (
        <ol className="mt-3 divide-y divide-primary-100 rounded-xl border border-primary-100 bg-white px-4 sm:px-6">
          {visit.asked.map(({ id, askedAt, text, withPhoto }) => (
            <li key={id} className="flex gap-3 py-3 text-sm">
              <time dateTime={askedAt} className="shrink-0 tabular-nums text-text-secondary">
                {formatTime(askedAt, dateLocale)}
              </time>
              <span className="min-w-0 whitespace-pre-wrap break-words text-text-primary">
                {text === null ? dict.photo : <span className="font-semibold">{text}</span>}
                {text !== null && withPhoto && (
                  <span className="text-text-secondary"> {dict.withPhoto}</span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

export function PersonVisits({ personId }: { personId: number }) {
  const dict = useAdminDict().people;
  const [page, setPage] = useState(1);
  const { data, loading, error, pagination, refetch } = useFetchData<AdminVisitDTO[]>(
    adminListUrl(`/api/admin/users/${String(personId)}/visits`, page, 20),
    {
      errorFallback: dict.errorVisits,
      refusals: { READING_NOT_RECORDED: dict.readingNotRecorded },
    },
  );

  useExistingPage(page, setPage, { loading, pagination });

  const visits = loading || error ? undefined : data;

  return (
    <section aria-label={dict.visits} className="mt-6">
      <LoadState loading={loading} error={error} onRetry={() => void refetch()} />
      {visits?.length === 0 && (
        <p className="mt-4 text-sm text-text-secondary">{dict.noQuestion}</p>
      )}
      {visits?.map((visit) => (
        <VisitCard key={visit.id} visit={visit} />
      ))}
      <AdminPagination
        page={page}
        totalPages={pagination?.totalPages ?? 0}
        total={pagination?.total ?? 0}
        onPageChange={setPage}
      />
    </section>
  );
}
