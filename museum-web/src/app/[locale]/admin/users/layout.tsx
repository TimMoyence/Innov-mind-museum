'use client';

import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { AdminPagination } from '@/components/admin/AdminPagination';
import { LoadState } from '@/components/admin/LoadState';
import { Badge } from '@/components/ui/Badge';
import { SelectField } from '@/components/ui/SelectField';
import { useAdminDict, useAdminLocale } from '@/lib/admin-dictionary';
import {
  AUDIENCE_BADGE_CLASSES,
  AUDIENCES,
  PeopleRefresh,
  personName,
  questionCount,
} from '@/lib/admin-people';
import { USER_ROLES } from '@/lib/admin-roles';
import type { Audience, UserRole } from '@/lib/admin-types';
import { useAdminList } from '@/lib/hooks/useAdminList';
import { formatShortDate, useDateLocale } from '@/lib/i18n-format';

function useDebouncedValue(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => {
      setDebounced(value);
    }, delay);
    return () => {
      clearTimeout(id);
    };
  }, [value, delay]);
  return debounced;
}

export default function UsersLayout({ children }: { children: ReactNode }) {
  const adminDict = useAdminDict();
  const dict = adminDict.people;
  const locale = useAdminLocale();
  const dateLocale = useDateLocale();
  const selected = useSelectedLayoutSegment();

  const [search, setSearch] = useState('');
  const [audience, setAudience] = useState<Audience | ''>('');
  const [role, setRole] = useState<UserRole | ''>('');
  const list = useAdminList({
    name: 'users',
    limit: 10,
    filters: { search: useDebouncedValue(search, 300), audience, role },
    errorFallback: adminDict.usersPage.errorLoad,
  });

  return (
    <PeopleRefresh.Provider value={list.refresh}>
      <div className="lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-8">
        <div className={selected === null ? undefined : 'hidden lg:block'}>
          <h1 className="text-2xl font-bold text-text-primary">{adminDict.users}</h1>

          <div className="mt-6 flex flex-col gap-3">
            <input
              type="search"
              aria-label={adminDict.usersPage.searchPlaceholder}
              placeholder={adminDict.usersPage.searchPlaceholder}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
              className="w-full rounded-lg border border-primary-400 bg-white px-4 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-200"
            />
            <div className="flex flex-wrap gap-3">
              <SelectField
                label={dict.category}
                value={audience}
                options={AUDIENCES}
                labelOf={(option) => dict.audiences[option]}
                allLabel={dict.allCategories}
                className="grow"
                onChange={setAudience}
              />
              <SelectField
                label={adminDict.usersPage.columnRole}
                value={role}
                options={USER_ROLES}
                allLabel={adminDict.usersPage.allRoles}
                className="grow"
                onChange={setRole}
              />
            </div>
          </div>

          <LoadState
            loading={list.loading && list.rows.length === 0}
            error={list.error}
            onRetry={list.refresh}
          />

          <div
            className={`mt-4 overflow-hidden rounded-xl border border-primary-100 bg-white ${list.rows.length === 0 && (list.loading || list.error) ? 'hidden' : ''}`}
          >
            <nav aria-label={adminDict.users}>
              <ul className="divide-y divide-primary-50">
                {list.rows.map((person) => (
                  <li key={person.id}>
                    <Link
                      href={`/${locale}/admin/users/${String(person.id)}`}
                      aria-current={selected === String(person.id) ? 'page' : undefined}
                      className="block border-s-4 border-transparent py-3 ps-3 pe-4 hover:bg-surface-muted aria-[current=page]:border-primary-600 aria-[current=page]:bg-primary-50"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-text-primary">
                          {personName(person, dict)}
                        </span>
                        {person.audience.audience !== 'visitor' && (
                          <Badge
                            className={`shrink-0 ${AUDIENCE_BADGE_CLASSES[person.audience.audience]}`}
                          >
                            {dict.audiences[person.audience.audience]}
                          </Badge>
                        )}
                      </span>
                      <span className="mt-0.5 block text-sm text-text-secondary">
                        {`${questionCount(person.questions, dict)} · ${formatShortDate(person.lastActivityAt, dateLocale)}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            {!list.loading && list.error === null && list.rows.length === 0 && (
              <p className="px-4 py-12 text-center text-sm text-text-muted">
                {adminDict.usersPage.emptyState}
              </p>
            )}
            <AdminPagination
              page={list.page}
              totalPages={list.totalPages}
              total={list.total}
              onPageChange={list.setPage}
            />
          </div>
        </div>

        <div className={selected === null ? 'mt-8 lg:mt-0' : undefined}>{children}</div>
      </div>
    </PeopleRefresh.Provider>
  );
}
