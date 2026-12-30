'use client';

import { useState } from 'react';
import { isEmail } from '@musaium/shared/validation';

import { ConsentField, Field, PublicForm } from '@/components/forms/PublicForm';
import { usePublicSubmit } from '@/components/forms/usePublicSubmit';
import type { Dictionary, Locale } from '@/lib/i18n';

interface BetaSignupSectionProps {
  dict: Dictionary['landing']['beta'];
  locale: Locale;
}

type ValidationKey = 'email' | 'consent';

export default function BetaSignupSection({ dict, locale }: BetaSignupSectionProps) {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<ValidationKey, string>>>({});
  const submission = usePublicSubmit('/api/leads/beta');

  function validate(): Partial<Record<ValidationKey, string>> {
    const next: Partial<Record<ValidationKey, string>> = {};
    if (!email.trim()) next.email = dict.errorValidation;
    else if (!isEmail(email.trim())) next.email = dict.errorEmail;
    if (!consent) next.consent = dict.errorValidation;
    return next;
  }

  function handleSubmit() {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    void submission.send({ email: email.trim(), consent: true });
  }

  return (
    <section id="beta-signup" aria-labelledby="beta-signup-heading">
      <div>
        <h2 id="beta-signup-heading" className="text-2xl font-semibold">
          {dict.heading}
        </h2>
        <p className="mt-3 text-base text-text-secondary">{dict.subheading}</p>
      </div>

      <div className="mt-8">
        <PublicForm dict={dict} submission={submission} onSubmit={handleSubmit}>
          <Field id="beta-email" label={dict.fieldEmail} error={errors.email}>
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

          <ConsentField
            id="beta-consent"
            dict={dict}
            locale={locale}
            error={errors.consent}
            checked={consent}
            onChange={setConsent}
          />
        </PublicForm>
      </div>
    </section>
  );
}
