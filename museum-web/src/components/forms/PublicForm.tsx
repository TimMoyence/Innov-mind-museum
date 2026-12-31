import type { ReactNode, SyntheticEvent } from 'react';
import { isEmail } from '@musaium/shared/validation';

import { AlertBanner } from '@/components/ui/AlertBanner';

import { FormFieldError } from './FormFieldError';
import { HoneypotField } from './HoneypotField';
import type { usePublicSubmit } from './usePublicSubmit';

interface ControlAttributes {
  id: string;
  required: true;
  'aria-required': true;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
  className: string;
}

interface FieldProps {
  id: string;
  label: string;
  error: string | undefined;
  labelHidden?: boolean;
  children: (attributes: ControlAttributes) => ReactNode;
}

export const Field = ({ id, label, error, labelHidden = false, children }: FieldProps) => (
  <div>
    <label
      htmlFor={id}
      className={labelHidden ? 'sr-only' : 'mb-1 block text-sm font-medium text-text-primary'}
    >
      {label}
    </label>
    {children({
      id,
      required: true,
      'aria-required': true,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error ? `${id}-error` : undefined,
      className: 'champ',
    })}
    <FormFieldError id={`${id}-error`} error={error} />
  </div>
);

interface EmailFieldProps {
  id: string;
  label: string;
  error: string | undefined;
  value: string;
  onChange: (value: string) => void;
}

export const EmailField = ({ value, onChange, ...field }: EmailFieldProps) => (
  <Field {...field}>
    {(attributes) => (
      <input
        {...attributes}
        name="email"
        type="email"
        autoComplete="email"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    )}
  </Field>
);

export const contactErrors = (
  { email, consent }: { email: string; consent: boolean },
  dict: { errorValidation: string; errorEmail: string },
): { email?: string; consent?: string } => {
  const errors: { email?: string; consent?: string } = {};
  if (!email.trim()) errors.email = dict.errorValidation;
  else if (!isEmail(email.trim())) errors.email = dict.errorEmail;
  if (!consent) errors.consent = dict.errorValidation;
  return errors;
};

interface ConsentFieldProps {
  id: string;
  dict: { fieldConsent: string; consentPrivacyLink: string };
  locale: string;
  error: string | undefined;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export const ConsentField = ({ id, dict, locale, error, checked, onChange }: ConsentFieldProps) => (
  <>
    <div className="flex items-start gap-3">
      <input
        id={id}
        name="consent"
        type="checkbox"
        required
        aria-required="true"
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-help`}
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
        className="case"
      />
      <label htmlFor={id} className="text-sm text-text-secondary">
        <span>{dict.fieldConsent}</span>{' '}
        <a id={`${id}-help`} href={`/${locale}/privacy`} className="lien">
          {dict.consentPrivacyLink}
        </a>
      </label>
    </div>
    <FormFieldError error={error} />
  </>
);

interface PublicFormProps {
  dict: { success: string; error: string; sending: string; submit: string };
  submission: Omit<ReturnType<typeof usePublicSubmit>, 'send'>;
  onSubmit: () => void;
  children: ReactNode;
}

export const PublicForm = ({ dict, submission, onSubmit, children }: PublicFormProps) => {
  const { website, setWebsite, submitting, submitted, failed } = submission;

  if (submitted) {
    return (
      <div role="status" aria-live="polite" className="rounded-2xl bg-surface-muted p-8">
        <p className="text-lg">{dict.success}</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        onSubmit();
      }}
      className="space-y-5"
      noValidate
    >
      {children}
      <HoneypotField value={website} onChange={setWebsite} />
      <div aria-live="polite" className="min-h-[1.5rem]">
        {failed ? <AlertBanner variant="error" message={dict.error} /> : null}
      </div>
      <button type="submit" className="bouton w-full" disabled={submitting}>
        {submitting ? dict.sending : dict.submit}
      </button>
    </form>
  );
};
