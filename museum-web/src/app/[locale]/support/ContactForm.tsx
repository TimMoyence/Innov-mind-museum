'use client';

import { useState } from 'react';
import { clampChars, isEmail, isWithinLimit, TEXT_LIMITS } from '@musaium/shared/validation';
import { Field, PublicForm } from '@/components/forms/PublicForm';
import { usePublicSubmit } from '@/components/forms/usePublicSubmit';
import type { Dictionary } from '@/lib/i18n';

interface ContactFormProps {
  dict: Dictionary['support']['contact'];
}

export default function ContactForm({ dict }: ContactFormProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Partial<Record<'name' | 'email' | 'message', string>>>({});
  const submission = usePublicSubmit('/api/support/contact');

  function validate(): typeof errors {
    const next: typeof errors = {};
    if (!isWithinLimit(name.trim(), TEXT_LIMITS.contactName)) next.name = dict.errorName;
    if (!isEmail(email.trim())) next.email = dict.errorEmail;
    if (!isWithinLimit(message.trim(), TEXT_LIMITS.contactMessage)) {
      next.message = dict.errorMessage.replace('{min}', String(TEXT_LIMITS.contactMessage.min));
    }
    return next;
  }

  function handleSubmit() {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    void submission.send({ name: name.trim(), email: email.trim(), message: message.trim() });
  }

  return (
    <PublicForm dict={dict} submission={submission} onSubmit={handleSubmit}>
      <Field id="contact-name" label={dict.namePlaceholder} error={errors.name} labelHidden>
        {(attributes) => (
          <input
            {...attributes}
            type="text"
            placeholder={dict.namePlaceholder}
            value={name}
            onChange={(event) => {
              setName(clampChars(event.target.value, TEXT_LIMITS.contactName.max));
            }}
          />
        )}
      </Field>

      <Field id="contact-email" label={dict.emailPlaceholder} error={errors.email} labelHidden>
        {(attributes) => (
          <input
            {...attributes}
            type="email"
            placeholder={dict.emailPlaceholder}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
            }}
          />
        )}
      </Field>

      <Field
        id="contact-message"
        label={dict.messagePlaceholder}
        error={errors.message}
        labelHidden
      >
        {(attributes) => (
          <textarea
            {...attributes}
            rows={5}
            placeholder={dict.messagePlaceholder}
            value={message}
            onChange={(event) => {
              setMessage(clampChars(event.target.value, TEXT_LIMITS.contactMessage.max));
            }}
          />
        )}
      </Field>
    </PublicForm>
  );
}
