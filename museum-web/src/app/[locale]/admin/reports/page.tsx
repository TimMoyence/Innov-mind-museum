'use client';

import { useState } from 'react';
import { clampChars, TEXT_LIMITS } from '@musaium/shared/validation';
import { apiPatch } from '@/lib/api';
import { useAdminDict } from '@/lib/admin-dictionary';
import { useDateLocale, formatShortDate } from '@/lib/i18n-format';
import { useAdminList } from '@/lib/hooks/useAdminList';
import { AdminList, ROW_ACTION_CLASSES } from '@/components/admin/AdminList';
import { Badge } from '@/components/ui/Badge';
import { BaseModal } from '@/components/ui/BaseModal';
import { ModalActions } from '@/components/ui/ModalActions';
import { SelectField } from '@/components/ui/SelectField';
import { REPORT_STATUSES, type Report, type ReportStatus } from '@/lib/admin-types';

const STATUS_COLORS: Record<ReportStatus, string> = {
  pending: 'bg-amber-100 text-amber-700',
  reviewed: 'bg-green-100 text-green-700',
  dismissed: 'bg-gray-100 text-gray-600',
};

const excerpt = (text: string): string => (text.length > 100 ? `${text.slice(0, 100)}...` : text);

export default function ReportsPage() {
  const adminDict = useAdminDict();

  const [statusFilter, setStatusFilter] = useState<ReportStatus | ''>('');

  const [editingReport, setEditingReport] = useState<Report | null>(null);
  const [newStatus, setNewStatus] = useState<ReportStatus>('reviewed');
  const [reviewerNotes, setReviewerNotes] = useState('');

  const dateLocale = useDateLocale();

  const list = useAdminList({
    name: 'reports',
    filters: { status: statusFilter },
    errorFallback: adminDict.reportsPage.errorLoad,
  });

  function closeModal() {
    setEditingReport(null);
  }

  function handleReview(report: Report) {
    return list.mutate({
      request: () =>
        apiPatch<Report>(`/api/admin/reports/${report.id}`, { status: newStatus, reviewerNotes }),
      onSaved: closeModal,
      errorFallback: adminDict.reportsPage.errorUpdate,
    });
  }

  return (
    <div>
      <AdminList
        title={adminDict.reports}
        subtitle={adminDict.reportsPage.subtitle}
        filters={
          <SelectField
            label={adminDict.common.allStatuses}
            value={statusFilter}
            options={REPORT_STATUSES}
            allLabel={adminDict.common.allStatuses}
            onChange={setStatusFilter}
          />
        }
        list={list}
        emptyLabel={adminDict.reportsPage.noReports}
        columns={[
          { header: adminDict.common.date, cell: (r) => formatShortDate(r.createdAt, dateLocale) },
          {
            header: adminDict.common.user,
            className: 'font-medium text-text-primary',
            cell: (r) => r.userId,
          },
          { header: adminDict.reportsPage.reason, cell: (r) => r.reason },
          {
            header: adminDict.reportsPage.message,
            wrap: true,
            className: 'max-w-xs truncate',
            cell: ({ messageText }) => (
              <span title={messageText ?? ''}>{messageText ? excerpt(messageText) : '—'}</span>
            ),
          },
          {
            header: adminDict.common.status,
            cell: (r) => <Badge className={STATUS_COLORS[r.status]}>{r.status}</Badge>,
          },
          {
            header: adminDict.common.actions,
            cell: (r) => (
              <button
                type="button"
                onClick={() => {
                  setEditingReport(r);
                  setNewStatus(r.status === 'pending' ? 'reviewed' : r.status);
                  setReviewerNotes(r.reviewerNotes ?? '');
                }}
                className={ROW_ACTION_CLASSES}
              >
                {adminDict.reportsPage.review}
              </button>
            ),
          },
        ]}
      />

      {editingReport && (
        <BaseModal
          open
          onClose={closeModal}
          title={adminDict.reportsPage.reviewReport}
          size="md"
          dismissable={!list.saving}
          footer={
            <ModalActions
              cancelLabel={adminDict.common.cancel}
              confirmLabel={adminDict.common.confirm}
              onCancel={closeModal}
              onConfirm={() => void handleReview(editingReport)}
              confirmBusy={list.saving}
            />
          }
        >
          <p className="mt-1 text-sm text-text-secondary">
            {adminDict.reportsPage.reason} : {editingReport.reason}
          </p>

          {editingReport.messageText && (
            <div className="mt-3 rounded-lg bg-surface-muted p-3 text-sm text-text-secondary">
              <p className="mb-1 text-xs font-medium text-text-muted">
                {adminDict.reportsPage.reportedMessage}
              </p>
              {editingReport.messageText}
            </div>
          )}

          <SelectField
            label={adminDict.reportsPage.review}
            value={newStatus}
            options={REPORT_STATUSES}
            className="mt-4 w-full"
            onChange={setNewStatus}
          />

          <textarea
            value={reviewerNotes}
            onChange={(e) => {
              setReviewerNotes(clampChars(e.target.value, TEXT_LIMITS.reviewerNotes.max));
            }}
            rows={3}
            placeholder={adminDict.reportsPage.reviewerNotesPlaceholder}
            className="mt-3 w-full rounded-lg border border-primary-200 bg-white px-4 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-200"
          />
        </BaseModal>
      )}
    </div>
  );
}
