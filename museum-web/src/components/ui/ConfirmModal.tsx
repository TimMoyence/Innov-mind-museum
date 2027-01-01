import { BaseModal } from '@/components/ui/BaseModal';
import { ModalActions } from '@/components/ui/ModalActions';

interface ConfirmModalProps {
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel: string;
  busy: boolean;
  destructive?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({
  title,
  body,
  confirmLabel,
  cancelLabel,
  busy,
  destructive,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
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
      {body && <p className="mt-2 text-sm text-text-secondary">{body}</p>}
    </BaseModal>
  );
}
