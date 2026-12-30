'use client';

import { useState } from 'react';
import { clampChars, isEmail, isWithinLimit, TEXT_LIMITS } from '@musaium/shared/validation';

import { ChoiceList } from '@/components/forms/ChoiceList';
import { ConsentField, Field, PublicForm } from '@/components/forms/PublicForm';
import { usePublicSubmit } from '@/components/forms/usePublicSubmit';
import type { Dictionary, Locale } from '@/lib/i18n';

interface B2bContactFormProps {
  dict: Dictionary['landing']['b2b']['contact'];
  locale: Locale;
}

type ValidationKey = 'email' | 'name' | 'museum' | 'role' | 'message' | 'consent';
type B2bRole = keyof Dictionary['landing']['b2b']['contact']['roleOptions'];

export default function B2bContactForm({ dict, locale }: B2bContactFormProps) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [museum, setMuseum] = useState('');
  const [role, setRole] = useState<B2bRole | ''>('');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<ValidationKey, string>>>({});
  const submission = usePublicSubmit('/api/leads/b2b');

  function validate(): Partial<Record<ValidationKey, string>> {
    const next: Partial<Record<ValidationKey, string>> = {};
    if (!email.trim()) next.email = dict.errorValidation;
    else if (!isEmail(email.trim())) next.email = dict.errorEmail;
    if (!isWithinLimit(name.trim(), TEXT_LIMITS.contactName)) next.name = dict.errorValidation;
    if (!isWithinLimit(museum.trim(), TEXT_LIMITS.leadMuseum)) next.museum = dict.errorValidation;
    if (!role) next.role = dict.errorValidation;
    if (!isWithinLimit(message.trim(), TEXT_LIMITS.contactMessage)) {
      next.message = dict.errorValidation;
    }
    if (!consent) next.consent = dict.errorValidation;
    return next;
  }

  function handleSubmit() {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0 || !role) {
      return;
    }
    void submission.send({
      email: email.trim(),
      name: name.trim(),
      museum: museum.trim(),
      role,
      message: message.trim(),
      consent: true,
    });
  }

  return (
    <PublicForm dict={dict} submission={submission} onSubmit={handleSubmit}>
      <Field id="b2b-email" label={dict.fieldEmail} error={errors.email}>
        {(attributes) => (
          <input
            {...attributes}
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
          />
        )}
      </Field>

      <Field id="b2b-name" label={dict.fieldName} error={errors.name}>
        {(attributes) => (
          <input
            {...attributes}
            name="name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(event) => {
              setName(clampChars(event.target.value, TEXT_LIMITS.contactName.max));
            }}
          />
        )}
      </Field>

      <Field id="b2b-museum" label={dict.fieldMuseum} error={errors.museum}>
        {(attributes) => (
          <input
            {...attributes}
            name="museum"
            type="text"
            autoComplete="organization"
            value={museum}
            onChange={(event) => {
              setMuseum(clampChars(event.target.value, TEXT_LIMITS.leadMuseum.max));
            }}
          />
        )}
      </Field>

      <Field id="b2b-role" label={dict.fieldRole} error={errors.role}>
        {(attributes) => (
          <ChoiceList
            {...attributes}
            options={dict.roleOptions}
            placeholder={dict.rolePlaceholder}
            value={role}
            onChange={setRole}
          />
        )}
      </Field>

      <Field id="b2b-message" label={dict.fieldMessage} error={errors.message}>
        {(attributes) => (
          <textarea
            {...attributes}
            name="message"
            rows={5}
            value={message}
            onChange={(event) => {
              setMessage(clampChars(event.target.value, TEXT_LIMITS.contactMessage.max));
            }}
          />
        )}
      </Field>

      <ConsentField
        id="b2b-consent"
        dict={dict}
        locale={locale}
        error={errors.consent}
        checked={consent}
        onChange={setConsent}
      />
    </PublicForm>
  );
}
