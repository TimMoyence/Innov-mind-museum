'use client';

import { useState } from 'react';
import { apiPatch } from '@/lib/api';
import { useAdminDict } from '@/lib/admin-dictionary';
import { useDateLocale, formatShortDate } from '@/lib/i18n-format';
import { useAdminList } from '@/lib/hooks/useAdminList';
import { AdminList } from '@/components/admin/AdminList';
import { ExportCsvButton } from '@/components/admin/ExportCsvButton';
import { Badge } from '@/components/ui/Badge';
import { BaseModal } from '@/components/ui/BaseModal';
import { SelectField } from '@/components/ui/SelectField';
import type { ModerationStatus, ReviewDTO, ReviewStatus } from '@/lib/admin-types';
import { REVIEW_STATUSES, MODERATION_STATUSES } from '@/lib/admin-types';

const STATUS_COLORS: Record<ReviewStatus, string> = {
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
};

export default function AdminReviewsPage() {
  const adminDict = useAdminDict();
  const dateLocale = useDateLocale();

  const [statusFilter, setStatusFilter] = useState<ReviewStatus | ''>('pending');

  const [moderating, setModerating] = useState<ReviewDTO | null>(null);
  const [decision, setDecision] = useState<ModerationStatus | null>(null);

  const list = useAdminList({
    name: 'reviews',
    filters: { status: statusFilter },
    errorFallback: adminDict.reviewsPage.errorLoad,
  });

  function closeModal() {
    setModerating(null);
    setDecision(null);
  }

  function handleModerate(review: ReviewDTO, status: ModerationStatus) {
    return list.mutate({
      request: () => apiPatch<{ review: ReviewDTO }>(`/api/admin/reviews/${review.id}`, { status }),
      onSaved: closeModal,
      errorFallback: adminDict.reviewsPage.errorModerate,
    });
  }

  return (
    <div>
      <AdminList
        title={adminDict.reviewsAdmin}
        subtitle={adminDict.reviewsPage.subtitle}
        action={<ExportCsvButton kind="reviews" />}
        filters={
          <>
            <label
              className="text-sm font-medium text-text-secondary"
              htmlFor="review-status-filter"
            >
              {adminDict.reviewsPage.filterStatus}
            </label>
            <SelectField
              id="review-status-filter"
              value={statusFilter}
              options={REVIEW_STATUSES}
              labelOf={(status) => adminDict.reviewsPage[status]}
              allLabel={adminDict.common.allStatuses}
              onChange={setStatusFilter}
            />
          </>
        }
        list={list}
        emptyLabel={adminDict.reviewsPage.noReviews}
        columns={[
          { header: adminDict.common.date, cell: (r) => formatShortDate(r.createdAt, dateLocale) },
          {
            header: adminDict.reviewsPage.author,
            className: 'font-medium text-text-primary',
            cell: (r) => r.userName,
          },
          {
            header: adminDict.reviewsPage.rating,
            className: 'text-text-primary',
            cell: (r) => <>{r.rating}/10</>,
          },
          {
            header: adminDict.reviewsPage.comment,
            wrap: true,
            className: 'max-w-md truncate',
            cell: (r) => r.comment,
          },
          {
            header: adminDict.common.status,
            cell: (r) => (
              <Badge className={STATUS_COLORS[r.status]}>{adminDict.reviewsPage[r.status]}</Badge>
            ),
          },
          {
            header: adminDict.common.actions,
            cell: (r) =>
              r.status === 'pending' ? (
                <div className="flex items-center gap-2">
                  {MODERATION_STATUSES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setModerating(r);
                        setDecision(s);
                      }}
                      className={`rounded-md px-3 py-1 text-xs font-medium ${
                        s === 'approved'
                          ? 'text-green-700 hover:bg-green-50'
                          : 'text-red-700 hover:bg-red-50'
                      }`}
                    >
                      {adminDict.reviewsPage[s === 'approved' ? 'approve' : 'reject']}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-text-muted">{adminDict.reviewsPage.moderated}</span>
              ),
          },
        ]}
      />

      {moderating && decision && (
        <BaseModal
          open
          onClose={closeModal}
          title={
            decision === 'approved'
              ? adminDict.reviewsPage.confirmApprove
              : adminDict.reviewsPage.confirmReject
          }
          size="md"
          dismissable={!list.saving}
          footer={
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg px-4 py-2 text-sm font-medium text-text-secondary hover:bg-surface-muted"
              >
                {adminDict.common.cancel}
              </button>
              <button
                type="button"
                disabled={list.saving}
                onClick={() => void handleModerate(moderating, decision)}
                className={`rounded-lg px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                  decision === 'approved'
                    ? 'bg-green-600 hover:bg-green-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {list.saving
                  ? '…'
                  : decision === 'approved'
                    ? adminDict.reviewsPage.approve
                    : adminDict.reviewsPage.reject}
              </button>
            </div>
          }
        >
          <p className="mt-2 text-sm text-text-secondary">{moderating.userName}</p>
          <p className="mt-1 text-sm text-text-primary">{moderating.rating}/10</p>
          <blockquote className="mt-3 border-l-4 border-primary-200 pl-4 text-sm italic text-text-secondary">
            {moderating.comment}
          </blockquote>
        </BaseModal>
      )}
    </div>
  );
}
