'use client';

import { useState } from 'react';
import { apiPatch } from '@/lib/api';
import { useAdminDict, useAdminLocale } from '@/lib/admin-dictionary';
import { useDateLocale, formatShortDate } from '@/lib/i18n-format';
import { useAdminList } from '@/lib/hooks/useAdminList';
import { AdminList, ROW_ACTION_CLASSES } from '@/components/admin/AdminList';
import { ExportCsvButton } from '@/components/admin/ExportCsvButton';
import { Badge } from '@/components/ui/Badge';
import { BaseModal } from '@/components/ui/BaseModal';
import { ModalActions } from '@/components/ui/ModalActions';
import { SelectField } from '@/components/ui/SelectField';
import type { Ticket, TicketStatus, TicketPriority } from '@/lib/admin-types';
import { TICKET_STATUSES, TICKET_PRIORITIES } from '@/lib/admin-types';
import { TICKET_PRIORITY_COLORS, TICKET_STATUS_COLORS } from '@/lib/ticket-colors';

export default function TicketsPage() {
  const adminDict = useAdminDict();
  const locale = useAdminLocale();
  const dateLocale = useDateLocale();

  const [statusFilter, setStatusFilter] = useState<TicketStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<TicketPriority | ''>('');

  const [editingTicket, setEditingTicket] = useState<Ticket | null>(null);
  const [newStatus, setNewStatus] = useState<TicketStatus>('open');
  const [newPriority, setNewPriority] = useState<TicketPriority>('low');

  const list = useAdminList({
    name: 'tickets',
    filters: { status: statusFilter, priority: priorityFilter },
    errorFallback: adminDict.ticketsPage.errorLoad,
  });

  function closeModal() {
    setEditingTicket(null);
  }

  function handleUpdate(ticket: Ticket) {
    return list.mutate({
      request: () =>
        apiPatch<Ticket>(`/api/admin/tickets/${ticket.id}`, {
          status: newStatus,
          priority: newPriority,
        }),
      onSaved: closeModal,
      errorFallback: adminDict.ticketsPage.errorUpdate,
    });
  }

  return (
    <div>
      <AdminList
        title={adminDict.tickets}
        subtitle={adminDict.ticketsPage.subtitle}
        action={<ExportCsvButton kind="tickets" />}
        filters={
          <>
            <SelectField
              label={adminDict.common.allStatuses}
              value={statusFilter}
              options={TICKET_STATUSES}
              allLabel={adminDict.common.allStatuses}
              onChange={setStatusFilter}
            />
            <SelectField
              label={adminDict.common.allPriorities}
              value={priorityFilter}
              options={TICKET_PRIORITIES}
              allLabel={adminDict.common.allPriorities}
              onChange={setPriorityFilter}
            />
          </>
        }
        list={list}
        emptyLabel={adminDict.ticketsPage.noTickets}
        columns={[
          { header: adminDict.common.date, cell: (t) => formatShortDate(t.createdAt, dateLocale) },
          {
            header: adminDict.common.subject,
            wrap: true,
            className: 'max-w-[200px] truncate font-medium text-text-primary',
            cell: (t) => t.subject,
          },
          { header: adminDict.common.user, cell: (t) => t.userId },
          {
            header: adminDict.common.status,
            cell: (t) => <Badge className={TICKET_STATUS_COLORS[t.status]}>{t.status}</Badge>,
          },
          {
            header: adminDict.common.priority,
            cell: (t) => <Badge className={TICKET_PRIORITY_COLORS[t.priority]}>{t.priority}</Badge>,
          },
          { header: adminDict.common.messages, cell: (t) => t.messageCount ?? 0 },
          {
            header: adminDict.common.actions,
            cell: (t) => (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTicket(t);
                    setNewStatus(t.status);
                    setNewPriority(t.priority);
                  }}
                  className={ROW_ACTION_CLASSES}
                >
                  {adminDict.ticketsPage.update}
                </button>
                <a href={`/${locale}/admin/support?ticket=${t.id}`} className={ROW_ACTION_CLASSES}>
                  {adminDict.ticketsPage.view}
                </a>
              </div>
            ),
          },
        ]}
      />

      {editingTicket && (
        <BaseModal
          open
          onClose={closeModal}
          title={adminDict.ticketsPage.updateTicket}
          size="sm"
          dismissable={!list.saving}
          footer={
            <ModalActions
              cancelLabel={adminDict.common.cancel}
              confirmLabel={adminDict.common.confirm}
              onCancel={closeModal}
              onConfirm={() => void handleUpdate(editingTicket)}
              confirmDisabled={
                newStatus === editingTicket.status && newPriority === editingTicket.priority
              }
              confirmBusy={list.saving}
            />
          }
        >
          <p className="mt-1 text-sm text-text-secondary">{editingTicket.subject}</p>

          <label className="mt-4 block text-sm font-medium text-text-secondary">
            {adminDict.common.status}
          </label>
          <SelectField
            label={adminDict.common.status}
            value={newStatus}
            options={TICKET_STATUSES}
            className="mt-1 w-full"
            onChange={setNewStatus}
          />

          <label className="mt-4 block text-sm font-medium text-text-secondary">
            {adminDict.common.priority}
          </label>
          <SelectField
            label={adminDict.common.priority}
            value={newPriority}
            options={TICKET_PRIORITIES}
            className="mt-1 w-full"
            onChange={setNewPriority}
          />
        </BaseModal>
      )}
    </div>
  );
}
