'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, use, useCallback, useEffect, useState } from 'react';

import { TierToggleButton } from '@/components/admin/TierToggleButton';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { Badge } from '@/components/ui/Badge';
import { BaseModal } from '@/components/ui/BaseModal';
import { ModalActions } from '@/components/ui/ModalActions';
import { SelectField } from '@/components/ui/SelectField';
import { Spinner } from '@/components/ui/Spinner';
import { useAdminDict, userActionRefusals } from '@/lib/admin-dictionary';
import { ROLE_BADGE_CLASSES, assignableRoles, canChangeRole, isAdminRole } from '@/lib/admin-roles';
import { apiDelete, apiGet, apiPatch, apiPost, ApiError, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { displayName } from '@/lib/display-name';
import { formatDateTime, useDateLocale } from '@/lib/i18n-format';

import type { AdminUserDTO, UserRole } from '@/lib/admin-types';

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
}

type Dict = ReturnType<typeof useAdminDict>;

interface SimpleConfirmModalProps {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  busy: boolean;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function SimpleConfirmModal({
  title,
  body,
  confirmLabel,
  cancelLabel,
  busy,
  destructive,
  onCancel,
  onConfirm,
}: SimpleConfirmModalProps) {
  return (
    <BaseModal
      open
      onClose={onCancel}
      title={title}
      size="md"
      dismissable={!busy}
      footer={
        <ModalActions
          cancelLabel={cancelLabel}
          confirmLabel={confirmLabel}
          onCancel={onCancel}
          onConfirm={onConfirm}
          confirmBusy={busy}
          destructive={destructive}
        />
      }
    >
      {body !== '' && <p className="mt-2 text-sm text-text-secondary">{body}</p>}
    </BaseModal>
  );
}

const ACTION_TONES = {
  primary: 'bg-primary-50 text-primary-700 hover:bg-primary-100',
  warning: 'bg-amber-50 text-amber-800 hover:bg-amber-100',
  danger: 'bg-red-50 text-red-700 hover:bg-red-100',
};

interface ActionButtonProps {
  tone: keyof typeof ACTION_TONES;
  label: string;
  onClick: () => void;
  blocked?: string | false;
}

function ActionButton({ tone, label, onClick, blocked = false }: ActionButtonProps) {
  return (
    <button
      type="button"
      disabled={blocked !== false}
      onClick={onClick}
      className={`rounded-lg px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${ACTION_TONES[tone]}`}
      title={blocked || undefined}
    >
      {label}
    </button>
  );
}

interface SectionProps {
  id: string;
  title: string;
  className?: string;
  children: ReactNode;
}

function Section({ id, title, className = '', children }: SectionProps) {
  return (
    <section
      aria-labelledby={`section-${id}`}
      className={`${className} rounded-xl border border-primary-100 bg-white p-6`}
    >
      <h2
        id={`section-${id}`}
        className="text-sm font-semibold uppercase tracking-wide text-text-secondary"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

interface UserSectionsProps {
  user: AdminUserDTO;
  viewerRole: UserRole | undefined;
  onUpdated: (next: AdminUserDTO) => void;
}

function UserSections({ user, viewerRole, onUpdated }: UserSectionsProps) {
  const dict = useAdminDict().userDetailPage;
  const dateLocale = useDateLocale();
  return (
    <div className="mt-8 grid gap-4 md:grid-cols-2">
      <Section id="identity" title={dict.sectionIdentity}>
        <dl className="mt-4 space-y-3 text-sm">
          <DescRow label={dict.fieldId}>{user.id}</DescRow>
          <DescRow label={dict.fieldEmail}>{user.email}</DescRow>
          <DescRow label={dict.fieldName}>{displayName(user)}</DescRow>
          <DescRow label={dict.fieldRole}>
            <Badge className={ROLE_BADGE_CLASSES[user.role]}>{user.role}</Badge>
          </DescRow>
          <DescRow label={dict.fieldMuseum}>
            {user.museumId !== null ? `#${String(user.museumId)}` : dict.noValue}
          </DescRow>
          <DescRow label={dict.tier.label}>
            <TierToggleButton
              user={user}
              viewerRole={viewerRole ?? 'visitor'}
              onUpdated={onUpdated}
            />
          </DescRow>
        </dl>
      </Section>

      <Section id="status" title={dict.sectionStatus}>
        <dl className="mt-4 space-y-3 text-sm">
          <DescRow label={dict.fieldVerified}>
            <StatusBadge
              active={user.emailVerified}
              labelOn={dict.badgeVerified}
              labelOff={dict.badgeUnverified}
            />
          </DescRow>
          <DescRow label={dict.fieldSuspended}>
            <StatusBadge
              active={user.suspended}
              labelOn={dict.badgeSuspended}
              labelOff={dict.badgeActive}
              warningOn
            />
          </DescRow>
          {user.deletedAt !== null && (
            <DescRow label={dict.fieldDeletedAt}>
              <Badge className="bg-red-100 text-red-700">
                {dict.badgeDeleted} · {formatDateTime(user.deletedAt, dateLocale)}
              </Badge>
            </DescRow>
          )}
        </dl>
      </Section>

      <Section id="lifecycle" title={dict.sectionLifecycle} className="md:col-span-2">
        <dl className="mt-4 grid gap-3 text-sm md:grid-cols-2">
          <DescRow label={dict.fieldCreated}>{formatDateTime(user.createdAt, dateLocale)}</DescRow>
          <DescRow label={dict.fieldUpdated}>{formatDateTime(user.updatedAt, dateLocale)}</DescRow>
        </dl>
      </Section>
    </div>
  );
}

interface UserActionsProps {
  user: AdminUserDTO;
  viewer: { id: number; role: UserRole };
  onUpdated: (next: AdminUserDTO) => void;
  onDeleted: () => void;
  onFlash: (message: string) => void;
  onError: (message: string | null) => void;
}

function UserActions({ user, viewer, onUpdated, onDeleted, onFlash, onError }: UserActionsProps) {
  const adminDict = useAdminDict();
  const dict = adminDict.userDetailPage;
  const [modal, setModal] = useState<'role' | 'suspension' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [newRole, setNewRole] = useState<UserRole>(user.role);
  const [deleteEmailTyped, setDeleteEmailTyped] = useState('');

  const path = `/api/admin/users/${String(user.id)}`;
  const suspension = user.suspended
    ? {
        action: 'unsuspend',
        button: dict.actionUnsuspend,
        title: dict.confirmUnsuspendTitle,
        body: dict.confirmUnsuspendBody,
        confirmLabel: dict.confirmUnsuspendButton,
        success: dict.successUnsuspended,
      }
    : {
        action: 'suspend',
        button: dict.actionSuspend,
        title: dict.confirmSuspendTitle,
        body: dict.confirmSuspendBody,
        confirmLabel: dict.confirmSuspendButton,
        success: dict.successSuspended,
      };

  const hideModal = () => {
    setModal(null);
    setDeleteEmailTyped('');
  };
  const closeModal = () => {
    if (!busy) hideModal();
  };

  const runMutation = async (
    action: () => Promise<{ user: AdminUserDTO } | undefined>,
    success: string,
    onSuccess?: () => void,
  ) => {
    setBusy(true);
    onError(null);
    try {
      const result = await action();
      if (result?.user) onUpdated(result.user);
      onFlash(success);
      hideModal();
      onSuccess?.();
    } catch (err) {
      onError(errorMessage(err, dict.errorAction, userActionRefusals(adminDict)));
    } finally {
      setBusy(false);
    }
  };

  const isSuperAdmin = viewer.role === 'super_admin';
  const isSelf = viewer.id === user.id;

  return (
    <>
      <Section id="actions" title={dict.actionsTitle} className="mt-8">
        <div className="mt-4 flex flex-wrap gap-3">
          {canChangeRole(viewer.role, user.role) && (
            <ActionButton
              tone="primary"
              label={dict.actionChangeRole}
              onClick={() => {
                setNewRole(user.role);
                setModal('role');
              }}
            />
          )}
          {isSuperAdmin && (
            <>
              <ActionButton
                tone="warning"
                label={suspension.button}
                blocked={isSelf && !user.suspended && dict.errorSelfAction}
                onClick={() => {
                  setModal('suspension');
                }}
              />
              <ActionButton
                tone="danger"
                label={dict.actionDelete}
                onClick={() => {
                  setModal('delete');
                }}
              />
            </>
          )}
        </div>
      </Section>

      {modal === 'role' && (
        <RoleChangeModal
          adminDict={adminDict}
          targetEmail={user.email}
          roles={assignableRoles(viewer.role)}
          newRole={newRole}
          onNewRoleChange={setNewRole}
          unchanged={newRole === user.role}
          busy={busy}
          onCancel={closeModal}
          onConfirm={() => {
            void runMutation(
              () => apiPatch<{ user: AdminUserDTO }>(`${path}/role`, { role: newRole }),
              dict.successRoleChanged,
            );
          }}
        />
      )}
      {modal === 'suspension' && (
        <SimpleConfirmModal
          title={suspension.title}
          body={suspension.body}
          confirmLabel={suspension.confirmLabel}
          cancelLabel={adminDict.common.cancel}
          busy={busy}
          destructive={!user.suspended}
          onCancel={closeModal}
          onConfirm={() => {
            void runMutation(
              () => apiPost<{ user: AdminUserDTO }>(`${path}/${suspension.action}`, undefined),
              suspension.success,
            );
          }}
        />
      )}
      {modal === 'delete' && (
        <DeleteConfirmModal
          dict={dict}
          cancelLabel={adminDict.common.cancel}
          targetEmail={user.email}
          typed={deleteEmailTyped}
          onTypedChange={setDeleteEmailTyped}
          canConfirm={deleteEmailTyped === user.email}
          busy={busy}
          onCancel={closeModal}
          onConfirm={() => {
            void runMutation(
              () => apiDelete<{ user: AdminUserDTO }>(path),
              dict.successDeleted,
              onDeleted,
            );
          }}
        />
      )}
    </>
  );
}

export default function UserDetailPage({ params }: PageProps) {
  const { locale, id } = use(params);
  const dict = useAdminDict().userDetailPage;
  const router = useRouter();
  const { user: viewer } = useAuth();
  const userId = Number.parseInt(id, 10);

  const [user, setUser] = useState<AdminUserDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const fetchUser = useCallback(async () => {
    if (Number.isNaN(userId)) {
      setError(dict.errorNotFound);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await apiGet<{ user: AdminUserDTO }>(`/api/admin/users/${String(userId)}`);
      setUser(data.user);
    } catch (err) {
      const missing = err instanceof ApiError && err.status === 404;
      setError(missing ? dict.errorNotFound : dict.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [userId, dict.errorNotFound, dict.errorGeneric]);

  useEffect(() => {
    void fetchUser();
  }, [fetchUser]);

  const list = `/${locale}/admin/users`;
  const back = (
    <Link href={list} className="text-sm text-primary-600 hover:underline">
      ← {dict.backToList}
    </Link>
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24" aria-live="polite">
        <Spinner label={dict.loading} />
      </div>
    );
  }

  if (error && !user) {
    return (
      <div className="max-w-xl">
        {back}
        <div className="mt-6 rounded-xl bg-red-50 p-6 text-red-700">{error}</div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div>
      {back}

      <h1 className="mt-3 text-2xl font-bold text-text-primary">{displayName(user)}</h1>
      <p className="mt-1 text-text-secondary">{dict.subtitle}</p>

      <AlertBanner variant="success" message={flash} className="mt-4" />
      <AlertBanner variant="error" message={error} className="mt-4" />

      <UserSections user={user} viewerRole={viewer?.role} onUpdated={setUser} />

      {viewer && isAdminRole(viewer.role) && user.deletedAt === null && (
        <UserActions
          user={user}
          viewer={viewer}
          onUpdated={setUser}
          onDeleted={() => {
            router.push(list);
          }}
          onFlash={setFlash}
          onError={setError}
        />
      )}
    </div>
  );
}

function DescRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4">
      <dt className="w-32 shrink-0 font-medium text-text-secondary">{label}</dt>
      <dd className="text-text-primary">{children}</dd>
    </div>
  );
}

function StatusBadge({
  active,
  labelOn,
  labelOff,
  warningOn,
}: {
  active: boolean;
  labelOn: string;
  labelOff: string;
  warningOn?: boolean;
}) {
  if (active) {
    return (
      <Badge className={warningOn ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-700'}>
        {labelOn}
      </Badge>
    );
  }
  return <Badge className="bg-gray-100 text-gray-600">{labelOff}</Badge>;
}

function RoleChangeModal({
  adminDict,
  targetEmail,
  roles,
  newRole,
  onNewRoleChange,
  unchanged,
  busy,
  onCancel,
  onConfirm,
}: {
  adminDict: Dict;
  targetEmail: string;
  roles: readonly UserRole[];
  newRole: UserRole;
  onNewRoleChange: (r: UserRole) => void;
  unchanged: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <BaseModal
      open
      onClose={onCancel}
      title={adminDict.usersPage.changeRole}
      size="sm"
      dismissable={!busy}
      footer={
        <ModalActions
          cancelLabel={adminDict.common.cancel}
          confirmLabel={adminDict.common.confirm}
          onCancel={onCancel}
          onConfirm={onConfirm}
          confirmDisabled={unchanged}
          confirmBusy={busy}
        />
      }
    >
      <p className="mt-1 text-sm text-text-secondary">{targetEmail}</p>
      <label htmlFor="new-role-select" className="mt-4 block text-sm text-text-secondary">
        {adminDict.userDetailPage.newRoleLabel}
      </label>
      <SelectField
        id="new-role-select"
        value={newRole}
        options={roles}
        className="mt-1 w-full"
        onChange={onNewRoleChange}
      />
    </BaseModal>
  );
}

function DeleteConfirmModal({
  dict,
  cancelLabel,
  targetEmail,
  typed,
  onTypedChange,
  canConfirm,
  busy,
  onCancel,
  onConfirm,
}: {
  dict: Dict['userDetailPage'];
  cancelLabel: string;
  targetEmail: string;
  typed: string;
  onTypedChange: (v: string) => void;
  canConfirm: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <BaseModal
      open
      onClose={onCancel}
      titleId="delete-modal-title"
      size="md"
      dismissable={!busy}
      footer={
        <ModalActions
          cancelLabel={cancelLabel}
          confirmLabel={dict.confirmDeleteButton}
          onCancel={onCancel}
          onConfirm={onConfirm}
          confirmDisabled={!canConfirm}
          confirmBusy={busy}
          destructive
        />
      }
    >
      <h2 id="delete-modal-title" className="text-lg font-bold text-red-700">
        {dict.confirmDeleteTitle}
      </h2>
      <p className="mt-2 text-sm text-text-secondary">{dict.confirmDeleteBody}</p>
      <p className="mt-3 text-sm">
        <span className="text-text-secondary">{dict.fieldEmail}: </span>
        <code className="rounded bg-surface-muted px-1.5 py-0.5 text-text-primary">
          {targetEmail}
        </code>
      </p>
      <label htmlFor="confirm-delete-email" className="mt-4 block text-sm text-text-secondary">
        {dict.confirmDeleteTypeEmailLabel}
      </label>
      <input
        id="confirm-delete-email"
        type="email"
        autoComplete="off"
        value={typed}
        onChange={(e) => {
          onTypedChange(e.target.value);
        }}
        className="mt-1 w-full rounded-lg border border-primary-200 bg-white px-4 py-2 text-sm text-text-primary focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-200"
      />
    </BaseModal>
  );
}
