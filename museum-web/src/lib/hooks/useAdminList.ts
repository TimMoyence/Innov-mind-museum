import { useState } from 'react';

import { adminListUrl } from '@/lib/admin-list-url';
import { errorMessage } from '@/lib/api';
import { useExistingPage, useFetchData } from '@/lib/hooks/useFetchData';
import type {
  AdminAuditLogDTO,
  AdminPersonDTO,
  Report,
  ReviewDTO,
  Ticket,
} from '@/lib/admin-types';

interface AdminLists {
  'audit-logs': AdminAuditLogDTO;
  reports: Report;
  reviews: ReviewDTO;
  tickets: Ticket;
  users: AdminPersonDTO;
}

interface AdminListRequest<Name extends keyof AdminLists> {
  name: Name;
  limit?: number;
  filters: Record<string, string>;
  errorFallback: string;
}

interface AdminListMutation {
  request: () => Promise<unknown>;
  onSaved: () => void;
  errorFallback: string;
  refusals?: Parameters<typeof errorMessage>[2];
}

export interface AdminListState<T> {
  rows: T[];
  loading: boolean;
  error: string | null;
  page: number;
  setPage: (page: number) => void;
  totalPages: number;
  total: number;
  saving: boolean;
  refresh: () => void;
  mutate: (mutation: AdminListMutation) => Promise<void>;
}

export function useAdminList<Name extends keyof AdminLists>({
  name,
  limit = 20,
  filters,
  errorFallback,
}: AdminListRequest<Name>): AdminListState<AdminLists[Name]> {
  const path = `/api/admin/${name}`;
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const firstPageUrl = adminListUrl(path, 1, limit, filters);
  const [listedUrl, setListedUrl] = useState(firstPageUrl);
  if (listedUrl !== firstPageUrl) {
    setListedUrl(firstPageUrl);
    setPage(1);
  }

  const { data, loading, error, pagination, refetch } = useFetchData<AdminLists[Name][]>(
    adminListUrl(path, page, limit, filters),
    { errorFallback },
  );

  useExistingPage(page, setPage, { loading, pagination });

  async function mutate({ request, onSaved, errorFallback, refusals }: AdminListMutation) {
    setSaving(true);
    setMutationError(null);
    try {
      await request();
      onSaved();
      void refetch();
    } catch (err) {
      setMutationError(errorMessage(err, errorFallback, refusals));
    } finally {
      setSaving(false);
    }
  }

  return {
    rows: data ?? [],
    loading,
    error: error ?? mutationError,
    page,
    setPage,
    totalPages: pagination?.totalPages ?? 0,
    total: pagination?.total ?? 0,
    saving,
    refresh: () => void refetch(),
    mutate,
  };
}
