'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiPatch } from '@/lib/api';
import { useAdminDict, useAdminLocale, userActionRefusals } from '@/lib/admin-dictionary';
import { useDateLocale, formatShortDate } from '@/lib/i18n-format';
import { ROLE_BADGE_CLASSES, USER_ROLES, assignableRoles, canChangeRole } from '@/lib/admin-roles';
import { useAuth } from '@/lib/auth';
import { useAdminList } from '@/lib/hooks/useAdminList';
import { AdminList, ROW_ACTION_CLASSES } from '@/components/admin/AdminList';
import { Badge } from '@/components/ui/Badge';
import { BaseModal } from '@/components/ui/BaseModal';
import { ModalActions } from '@/components/ui/ModalActions';
import { SelectField } from '@/components/ui/SelectField';
import type { AdminUserDTO, UserRole } from '@/lib/admin-types';
import { displayName } from '@/lib/display-name';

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

export default function UsersPage() {
  const adminDict = useAdminDict();
  const { user: currentUser } = useAuth();
  const locale = useAdminLocale();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');

  const [editingUser, setEditingUser] = useState<AdminUserDTO | null>(null);
  const [newRole, setNewRole] = useState<UserRole>('visitor');

  const debouncedSearch = useDebouncedValue(search, 300);

  const dateLocale = useDateLocale();

  const list = useAdminList({
    name: 'users',
    limit: 10,
    filters: { search: debouncedSearch, role: roleFilter },
    errorFallback: adminDict.usersPage.errorLoad,
  });

  function closeModal() {
    setEditingUser(null);
  }

  function handleChangeRole(user: AdminUserDTO) {
    return list.mutate({
      request: () => apiPatch<AdminUserDTO>(`/api/admin/users/${user.id}/role`, { role: newRole }),
      onSaved: closeModal,
      errorFallback: adminDict.usersPage.errorRoleChange,
      refusals: userActionRefusals(adminDict),
    });
  }

  return (
    <div>
      <AdminList
        title={adminDict.users}
        subtitle={adminDict.usersPage.subtitle}
        filters={
          <>
            <input
              type="text"
              placeholder={adminDict.usersPage.searchPlaceholder}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
              className="w-full rounded-lg border border-primary-200 bg-white px-4 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-200 sm:max-w-xs"
            />
            <SelectField
              label={adminDict.usersPage.columnRole}
              value={roleFilter}
              options={USER_ROLES}
              allLabel={adminDict.usersPage.allRoles}
              onChange={setRoleFilter}
            />
          </>
        }
        list={list}
        emptyLabel={adminDict.usersPage.emptyState}
        columns={[
          {
            header: adminDict.usersPage.columnName,
            className: 'font-medium text-text-primary',
            cell: displayName,
          },
          { header: 'Email', cell: (u) => u.email },
          {
            header: adminDict.usersPage.columnRole,
            cell: (u) => <Badge className={ROLE_BADGE_CLASSES[u.role]}>{u.role}</Badge>,
          },
          {
            header: adminDict.usersPage.columnStatus,
            cell: (u) =>
              u.emailVerified ? (
                <Badge className="bg-green-100 text-green-700">{adminDict.common.active}</Badge>
              ) : (
                <Badge className="bg-gray-100 text-gray-600">{adminDict.common.inactive}</Badge>
              ),
          },
          { header: adminDict.common.date, cell: (u) => formatShortDate(u.createdAt, dateLocale) },
          {
            header: adminDict.common.actions,
            cell: (u) => (
              <div className="flex items-center gap-2">
                <Link
                  href={`/${locale}/admin/users/${String(u.id)}`}
                  aria-label={adminDict.usersPage.viewAria}
                  className={ROW_ACTION_CLASSES}
                >
                  {adminDict.usersPage.view}
                </Link>
                {canChangeRole(currentUser?.role, u.role) && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUser(u);
                      setNewRole(u.role);
                    }}
                    className={ROW_ACTION_CLASSES}
                  >
                    {adminDict.usersPage.changeRole}
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      {editingUser && (
        <BaseModal
          open
          onClose={closeModal}
          title={adminDict.usersPage.changeRole}
          size="sm"
          dismissable={!list.saving}
          footer={
            <ModalActions
              cancelLabel={adminDict.common.cancel}
              confirmLabel={adminDict.common.confirm}
              onCancel={closeModal}
              onConfirm={() => void handleChangeRole(editingUser)}
              confirmDisabled={newRole === editingUser.role}
              confirmBusy={list.saving}
            />
          }
        >
          <p className="mt-1 text-sm text-text-secondary">
            {displayName(editingUser)} ({editingUser.email})
          </p>

          <SelectField
            label={adminDict.usersPage.changeRole}
            value={newRole}
            options={assignableRoles(currentUser?.role)}
            className="mt-4 w-full"
            onChange={setNewRole}
          />
        </BaseModal>
      )}
    </div>
  );
}
