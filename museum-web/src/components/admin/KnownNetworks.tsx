'use client';

import { useRef, useState } from 'react';

import { ROW_ACTION_CLASSES } from '@/components/admin/AdminList';
import { LoadState } from '@/components/admin/LoadState';
import { Section } from '@/components/admin/Section';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { Badge } from '@/components/ui/Badge';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { SelectField } from '@/components/ui/SelectField';
import { useAdminDict } from '@/lib/admin-dictionary';
import { AUDIENCE_BADGE_CLASSES, AUDIENCES, usePeopleRefresh } from '@/lib/admin-people';
import type { Audience, GuestBurstDTO, KnownNetworkDTO } from '@/lib/admin-types';
import { apiDelete, apiPost, errorMessage } from '@/lib/api';
import { useFetchData } from '@/lib/hooks/useFetchData';

type NetworkDraft = Pick<KnownNetworkDTO, 'network' | 'name' | 'audience'>;

const PATH = '/api/admin/networks';
const EMPTY: NetworkDraft = { network: '', name: '', audience: 'team' };
const INPUT_CLASSES =
  'mt-1 block w-full rounded-lg border border-primary-400 bg-white px-4 py-2 text-sm text-text-primary read-only:bg-surface-muted focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-200';

export function KnownNetworks() {
  const adminDict = useAdminDict();
  const dict = adminDict.people.networks;
  const { audiences, category } = adminDict.people;
  const refreshPeople = usePeopleRefresh();
  const { data, loading, error, refetch } = useFetchData<{
    networks: KnownNetworkDTO[];
    bursts: GuestBurstDTO[];
  }>(PATH, { errorFallback: dict.errorLoad });
  const nameField = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(EMPTY);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState<KnownNetworkDTO | null>(null);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  const edit = (next: NetworkDraft, known: boolean) => {
    setDraft(next);
    setEditing(known);
    setRefusal(null);
  };
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setRefusal(null);
    try {
      await action();
      edit(EMPTY, false);
      void refetch();
      refreshPeople();
    } catch (err) {
      setRefusal(
        errorMessage(err, adminDict.userDetailPage.errorAction, {
          NETWORK_INVALID: dict.invalid,
          NETWORK_TOO_WIDE: dict.tooWide,
          NETWORK_NOT_PUBLIC: dict.notPublic,
        }),
      );
    } finally {
      setRemoving(null);
      setBusy(false);
    }
  };

  return (
    <Section id="networks" title={dict.title}>
      <LoadState loading={loading && !data} error={error} onRetry={() => void refetch()} />
      {data?.bursts.map(({ network, guests }) => (
        <div
          key={network}
          role="status"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          <span className="wrap-anywhere">
            {dict.burst.replace('{guests}', String(guests)).replace('{network}', network)}
          </span>
          <button
            type="button"
            onClick={() => {
              edit({ ...EMPTY, network }, false);
              nameField.current?.focus();
            }}
            className="rounded-lg border border-amber-800 px-3 py-1.5 font-medium hover:bg-amber-100"
          >
            {dict.classify}
          </button>
        </div>
      ))}
      <ul className="mt-4 divide-y divide-primary-50">
        {data?.networks.map((known) => (
          <li
            key={known.id}
            className="grid items-center gap-x-3 gap-y-2 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_9rem_auto]"
          >
            <span>
              <span className="block font-medium text-text-primary">{known.name}</span>
              <code className="break-all text-text-secondary">{known.network}</code>
            </span>
            <span>
              <Badge className={AUDIENCE_BADGE_CLASSES[known.audience]}>
                {audiences[known.audience]}
              </Badge>
            </span>
            <span className="-ms-3 flex gap-1 sm:ms-0">
              <button
                type="button"
                aria-label={dict.editNamed.replace('{name}', known.name)}
                onClick={() => {
                  edit(
                    { network: known.network, name: known.name, audience: known.audience },
                    true,
                  );
                }}
                className={ROW_ACTION_CLASSES}
              >
                {dict.edit}
              </button>
              <button
                type="button"
                aria-label={dict.removeNamed.replace('{name}', known.name)}
                onClick={() => {
                  setRemoving(known);
                }}
                className={ROW_ACTION_CLASSES}
              >
                {dict.remove}
              </button>
            </span>
          </li>
        ))}
      </ul>

      <form
        className="mt-4 grid gap-3 border-t border-primary-100 pt-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => apiPost(PATH, draft));
        }}
      >
        <label className="text-sm text-text-secondary">
          {dict.address}
          <input
            required
            readOnly={editing}
            value={draft.network}
            onChange={(event) => {
              setDraft({ ...draft, network: event.target.value });
            }}
            className={INPUT_CLASSES}
          />
        </label>
        <label className="text-sm text-text-secondary">
          {dict.name}
          <input
            ref={nameField}
            required
            maxLength={80}
            value={draft.name}
            onChange={(event) => {
              setDraft({ ...draft, name: event.target.value });
            }}
            className={`${INPUT_CLASSES} scroll-mb-36`}
          />
        </label>
        <SelectField
          label={category}
          value={draft.audience}
          options={AUDIENCES}
          labelOf={(option) => audiences[option]}
          onChange={(audience: Audience) => {
            setDraft({ ...draft, audience });
          }}
        />
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:opacity-50"
          >
            {dict.save}
          </button>
          {editing && (
            <button
              type="button"
              onClick={() => {
                edit(EMPTY, false);
              }}
              className={ROW_ACTION_CLASSES}
            >
              {adminDict.common.cancel}
            </button>
          )}
        </div>
      </form>
      <AlertBanner variant="error" message={refusal} className="mt-3" />

      {removing && (
        <ConfirmModal
          title={dict.confirmRemove.replace('{name}', removing.name)}
          confirmLabel={dict.remove}
          cancelLabel={adminDict.common.cancel}
          busy={busy}
          destructive
          onCancel={() => {
            setRemoving(null);
          }}
          onConfirm={() => void run(() => apiDelete(`${PATH}/${String(removing.id)}`))}
        />
      )}
    </Section>
  );
}
