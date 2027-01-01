'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, use, useState } from 'react';

import { LoadState } from '@/components/admin/LoadState';
import { PersonCategory } from '@/components/admin/PersonCategory';
import { PersonVisits } from '@/components/admin/PersonVisits';
import { Section } from '@/components/admin/Section';
import { TierToggleButton } from '@/components/admin/TierToggleButton';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { Badge } from '@/components/ui/Badge';
import { BaseModal } from '@/components/ui/BaseModal';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { ModalActions } from '@/components/ui/ModalActions';
import { SelectField } from '@/components/ui/SelectField';
import { Spinner } from '@/components/ui/Spinner';
import { useAdminDict, userActionRefusals } from '@/lib/admin-dictionary';
import { personName, usePeopleRefresh } from '@/lib/admin-people';
import { ROLE_BADGE_CLASSES, assignableRoles, canChangeRole, isAdminRole } from '@/lib/admin-roles';
import { apiDelete, apiPatch, apiPost, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useFetchData } from '@/lib/hooks/useFetchData';
import { formatDateTime, formatUnbrokenDate, useDateLocale } from '@/lib/i18n-format';

import type { AdminPersonDTO, UserRole } from '@/lib/admin-types';

interface PageProps {
  params: Promise<{ locale: string; id: string }>;
}

type Dict = ReturnType<typeof useAdminDict>;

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

interface AccountFieldsProps {
  user: AdminPersonDTO;
  viewerRole: UserRole | undefined;
  onUpdated: () => void;
}

function AccountFields({ user, viewerRole, onUpdated }: AccountFieldsProps) {
  const dict = useAdminDict().userDetailPage;
  const dateLocale = useDateLocale();
  return (
    <dl className="mt-4 space-y-3 text-sm">
      <DescRow label={dict.fieldId}>{user.id}</DescRow>
      <DescRow label={dict.fieldRole}>
        <Badge className={ROLE_BADGE_CLASSES[user.role]}>{user.role}</Badge>
      </DescRow>
      <DescRow label={dict.fieldMuseum}>
        {user.museumId !== null ? `#${String(user.museumId)}` : dict.noValue}
      </DescRow>
      <DescRow label={dict.tier.label}>
        <TierToggleButton user={user} viewerRole={viewerRole ?? 'visitor'} onUpdated={onUpdated} />
      </DescRow>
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
      <DescRow label={dict.fieldUpdated}>{formatDateTime(user.updatedAt, dateLocale)}</DescRow>
    </dl>
  );
}

interface UserActionsProps {
  user: AdminPersonDTO;
  viewer: { id: number; role: UserRole };
  onUpdated: () => void;
  onDeleted: () => void;
  onFlash: (message: string | null) => void;
  onError: (message: string | null) => void;
}

function UserActions({ user, viewer, onUpdated, onDeleted, onFlash, onError }: UserActionsProps) {
  const adminDict = useAdminDict();
  const dict = adminDict.userDetailPage;
  const [modal, setModal] = useState<'role' | 'suspension' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [newRole, setNewRole] = useState<UserRole>(user.role);
  const [deleteEmailTyped, setDeleteEmailTyped] = useState('');

  const email = user.email ?? '';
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
    action: () => Promise<unknown>,
    success: string,
    onSuccess: () => void = onUpdated,
  ) => {
    setBusy(true);
    onFlash(null);
    onError(null);
    try {
      await action();
      onFlash(success);
      onSuccess();
    } catch (err) {
      onError(errorMessage(err, dict.errorAction, userActionRefusals(adminDict)));
    } finally {
      hideModal();
      setBusy(false);
    }
  };

  const isSuperAdmin = viewer.role === 'super_admin';
  const isSelf = viewer.id === user.id;

  return (
    <>
      <div className="mt-6 flex flex-wrap gap-3 border-t border-primary-100 pt-4">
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

      {modal === 'role' && (
        <RoleChangeModal
          adminDict={adminDict}
          targetEmail={email}
          roles={assignableRoles(viewer.role)}
          newRole={newRole}
          onNewRoleChange={setNewRole}
          unchanged={newRole === user.role}
          busy={busy}
          onCancel={closeModal}
          onConfirm={() => {
            void runMutation(
              () => apiPatch(`${path}/role`, { role: newRole }),
              dict.successRoleChanged,
            );
          }}
        />
      )}
      {modal === 'suspension' && (
        <ConfirmModal
          title={suspension.title}
          body={suspension.body}
          confirmLabel={suspension.confirmLabel}
          cancelLabel={adminDict.common.cancel}
          busy={busy}
          destructive={!user.suspended}
          onCancel={closeModal}
          onConfirm={() => {
            void runMutation(
              () => apiPost(`${path}/${suspension.action}`, undefined),
              suspension.success,
            );
          }}
        />
      )}
      {modal === 'delete' && (
        <DeleteConfirmModal
          dict={dict}
          cancelLabel={adminDict.common.cancel}
          targetEmail={email}
          typed={deleteEmailTyped}
          onTypedChange={setDeleteEmailTyped}
          canConfirm={deleteEmailTyped === user.email}
          busy={busy}
          onCancel={closeModal}
          onConfirm={() => {
            void runMutation(() => apiDelete(path), dict.successDeleted, onDeleted);
          }}
        />
      )}
    </>
  );
}

interface AccountPartProps {
  person: AdminPersonDTO;
  list: string;
  onChanged: () => void;
}

function AccountPart({ person, list, onChanged }: AccountPartProps) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const dict = useAdminDict().userDetailPage;
  const router = useRouter();
  const { user: viewer } = useAuth();
  const refreshPeople = usePeopleRefresh();

  return (
    <Section id="account" title={dict.sectionAccount} className="mt-8">
      <AccountFields user={person} viewerRole={viewer?.role} onUpdated={onChanged} />
      <AlertBanner variant="success" message={flash} className="mt-4" />
      <AlertBanner variant="error" message={refusal} className="mt-4" />
      {viewer && isAdminRole(viewer.role) && (
        <UserActions
          user={person}
          viewer={viewer}
          onUpdated={onChanged}
          onDeleted={() => {
            refreshPeople();
            router.push(list);
          }}
          onFlash={setFlash}
          onError={setRefusal}
        />
      )}
    </Section>
  );
}

function PersonSheet({ id, list }: { id: string; list: string }) {
  const adminDict = useAdminDict();
  const dict = adminDict.userDetailPage;
  const dateLocale = useDateLocale();
  const { user: viewer } = useAuth();
  const refreshPeople = usePeopleRefresh();
  const { data, error, refetch } = useFetchData<{ user: AdminPersonDTO }>(
    `/api/admin/users/${encodeURIComponent(id)}`,
    {
      errorFallback: dict.errorGeneric,
      refusals: { NOT_FOUND: dict.errorNotFound, BAD_REQUEST: dict.errorNotFound },
    },
  );

  if (!data) {
    return error ? (
      <div className="lg:-mt-4">
        <LoadState
          loading={false}
          error={error}
          onRetry={error === dict.errorNotFound ? undefined : () => void refetch()}
        />
      </div>
    ) : (
      <div className="flex items-center justify-center py-24" aria-live="polite">
        <Spinner label={dict.loading} />
      </div>
    );
  }

  const person = data.user;
  const changed = () => {
    void refetch();
    refreshPeople();
  };

  return (
    <>
      <h1 className="mt-3 text-2xl font-bold text-text-primary lg:mt-0">
        {personName(person, adminDict.people)}
      </h1>
      <p className="mt-1 text-sm text-text-secondary">
        {person.email !== null && <span className="wrap-anywhere">{person.email}</span>}
        {person.email !== null && ' · '}
        {(person.guest ? adminDict.people.trialSince : adminDict.people.accountSince).replace(
          '{date}',
          formatUnbrokenDate(person.createdAt, dateLocale),
        )}
      </p>
      <PersonCategory
        person={person}
        canChange={viewer?.role === 'super_admin'}
        onChanged={changed}
      />

      <AlertBanner variant="error" message={error} className="mt-4" />

      <PersonVisits personId={person.id} />

      {!person.guest && <AccountPart person={person} list={list} onChanged={changed} />}
    </>
  );
}

export default function UserDetailPage({ params }: PageProps) {
  const { locale, id } = use(params);
  const dict = useAdminDict().userDetailPage;
  const list = `/${locale}/admin/users`;

  return (
    <div>
      <Link
        href={list}
        className="inline-block py-1 text-sm text-primary-600 hover:underline lg:hidden"
      >
        ← {dict.backToList}
      </Link>
      <PersonSheet key={id} id={id} list={list} />
    </div>
  );
}

function DescRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-4">
      <dt className="w-32 shrink-0 font-medium text-text-secondary">{label}</dt>
      <dd className="min-w-0 wrap-anywhere text-text-primary">{children}</dd>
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
        className="mt-1 w-full rounded-lg border border-primary-400 bg-white px-4 py-2 text-sm text-text-primary focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-200"
      />
    </BaseModal>
  );
}
