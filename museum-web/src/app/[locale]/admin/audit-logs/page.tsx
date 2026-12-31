'use client';

import { useState } from 'react';
import { useAdminDict } from '@/lib/admin-dictionary';
import { useDateLocale, formatDate } from '@/lib/i18n-format';
import { useAdminList } from '@/lib/hooks/useAdminList';
import { AdminList } from '@/components/admin/AdminList';
import { Badge } from '@/components/ui/Badge';

export default function AuditLogsPage() {
  const adminDict = useAdminDict();
  const dateLocale = useDateLocale();

  const [actionFilter, setActionFilter] = useState('');

  const list = useAdminList({
    name: 'audit-logs',
    filters: { action: actionFilter },
    errorFallback: adminDict.auditLogsPage.errorLoad,
  });

  return (
    <div>
      <AdminList
        title={adminDict.auditLogs}
        subtitle={adminDict.auditLogsPage.subtitle}
        filters={
          <input
            type="text"
            placeholder={adminDict.auditLogsPage.filterPlaceholder}
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
            }}
            className="w-full rounded-lg border border-primary-200 bg-white px-4 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-200 sm:max-w-xs"
          />
        }
        list={list}
        emptyLabel={adminDict.auditLogsPage.emptyState}
        tableLabel={adminDict.auditLogsPage.tableAriaLabel}
        columns={[
          {
            header: adminDict.common.date,
            cell: (log) =>
              formatDate(log.createdAt, dateLocale, {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              }),
          },
          {
            header: adminDict.auditLogsPage.columnUser,
            cell: (log) => (log.actorId != null ? `#${String(log.actorId)}` : '—'),
          },
          {
            header: adminDict.auditLogsPage.columnAction,
            cell: (log) => <Badge className="bg-primary-50 text-primary-700">{log.action}</Badge>,
          },
          {
            header: adminDict.auditLogsPage.columnResource,
            cell: (log) => (
              <>
                {log.targetType ?? '—'}
                {log.targetId ? ` #${log.targetId.slice(0, 8)}` : ''}
              </>
            ),
          },
          {
            header: adminDict.auditLogsPage.columnDetails,
            wrap: true,
            className: 'max-w-xs truncate text-text-muted',
            cell: (log) => (log.metadata ? JSON.stringify(log.metadata) : '—'),
          },
          { header: 'IP', className: 'text-text-muted', cell: (log) => log.ip ?? '—' },
        ]}
      />
    </div>
  );
}
