import type { ReactNode } from 'react';

import { AdminHeader } from '@/components/admin/AdminHeader';
import { AdminPagination } from '@/components/admin/AdminPagination';
import { LoadState } from '@/components/admin/LoadState';
import { TableDataCell } from '@/components/ui/TableDataCell';
import { TableHeaderCell } from '@/components/ui/TableHeaderCell';
import type { AdminListState } from '@/lib/hooks/useAdminList';

export const ROW_ACTION_CLASSES =
  'rounded-md px-3 py-1 text-xs font-medium text-primary-600 hover:bg-primary-50';

interface AdminListColumn<T> {
  header: string;
  cell: (row: T) => ReactNode;
  wrap?: boolean;
  className?: string;
}

interface AdminListProps<T> {
  title: string;
  subtitle: string;
  action?: ReactNode;
  filters: ReactNode;
  list: AdminListState<T>;
  columns: AdminListColumn<T>[];
  emptyLabel: string;
  tableLabel?: string;
}

export function AdminList<T extends { id: string | number }>({
  title,
  subtitle,
  action,
  filters,
  list,
  columns,
  emptyLabel,
  tableLabel,
}: AdminListProps<T>) {
  const region = tableLabel ? { tabIndex: 0, role: 'region', 'aria-label': tableLabel } : {};

  return (
    <>
      <AdminHeader title={title} subtitle={subtitle}>
        {action}
      </AdminHeader>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">{filters}</div>

      <LoadState loading={list.loading} error={list.error} />

      {!list.loading && (
        <div className="mt-6 overflow-hidden rounded-xl border border-primary-100 bg-white">
          <div className="overflow-x-auto" {...region}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-primary-100 bg-surface-elevated">
                <tr>
                  {columns.map(({ header }) => (
                    <TableHeaderCell key={header}>{header}</TableHeaderCell>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-primary-50">
                {list.rows.length === 0 && (
                  <tr>
                    <td colSpan={columns.length} className="px-6 py-12 text-center text-text-muted">
                      {emptyLabel}
                    </td>
                  </tr>
                )}
                {list.rows.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-muted/50">
                    {columns.map(({ header, cell, wrap, className }) => (
                      <TableDataCell key={header} nowrap={!wrap} className={className}>
                        {cell(row)}
                      </TableDataCell>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <AdminPagination
            page={list.page}
            totalPages={list.totalPages}
            total={list.total}
            onPageChange={list.setPage}
          />
        </div>
      )}
    </>
  );
}
