'use client';

import { useState } from 'react';

import { AlertBanner } from '@/components/ui/AlertBanner';
import { Badge } from '@/components/ui/Badge';
import { BaseModal } from '@/components/ui/BaseModal';
import { ModalActions } from '@/components/ui/ModalActions';
import { SelectField } from '@/components/ui/SelectField';
import { useAdminDict } from '@/lib/admin-dictionary';
import { AUDIENCE_BADGE_CLASSES, AUDIENCE_CHOICES, audienceReason } from '@/lib/admin-people';
import type { AdminPersonDTO, Audience } from '@/lib/admin-types';
import { apiPatch } from '@/lib/api';

interface PersonCategoryProps {
  person: AdminPersonDTO;
  canChange: boolean;
  onChanged: () => void;
}

export function PersonCategory({ person, canChange, onChanged }: PersonCategoryProps) {
  const adminDict = useAdminDict();
  const dict = adminDict.people;
  const { audience, reason } = person.audience;
  const chosen: Audience | '' = reason.kind === 'manual' ? audience : '';
  const [choice, setChoice] = useState<Audience | '' | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const close = () => {
    setChoice(null);
    setFailed(false);
  };
  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await apiPatch(`/api/admin/users/${String(person.id)}/audience`, {
        choice: choice === '' ? null : choice,
      });
      close();
      onChanged();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
      <Badge className={AUDIENCE_BADGE_CLASSES[audience]}>{dict.audiences[audience]}</Badge>
      <span className="text-text-secondary">{audienceReason(person, dict)}</span>
      {canChange && (
        <button
          type="button"
          onClick={() => {
            setChoice(chosen);
          }}
          className="rounded-lg border border-primary-400 bg-white px-3 py-1.5 font-medium text-primary-700 hover:bg-primary-50"
        >
          {dict.changeCategory}
        </button>
      )}

      {choice !== null && (
        <BaseModal
          open
          onClose={close}
          title={dict.changeCategory}
          size="sm"
          dismissable={!busy}
          footer={
            <ModalActions
              cancelLabel={adminDict.common.cancel}
              confirmLabel={adminDict.common.confirm}
              onCancel={close}
              onConfirm={() => void save()}
              confirmDisabled={choice === chosen}
              confirmBusy={busy}
            />
          }
        >
          <SelectField<Audience>
            label={dict.category}
            value={choice}
            options={AUDIENCE_CHOICES}
            labelOf={(option) => dict.audiences[option]}
            allLabel={dict.automatic}
            className="mt-4 w-full"
            onChange={setChoice}
          />
          <AlertBanner
            variant="error"
            message={failed ? adminDict.userDetailPage.errorAction : null}
            className="mt-3"
          />
        </BaseModal>
      )}
    </div>
  );
}
