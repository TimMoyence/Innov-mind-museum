'use client';

import { useState } from 'react';

import { ConsentField, contactErrors, EmailField, PublicForm } from '@/components/forms/PublicForm';
import { usePublicSubmit } from '@/components/forms/usePublicSubmit';
import type { Dictionary, Locale } from '@/lib/i18n';

interface BetaSignupSectionProps {
  dict: Dictionary['landing']['beta'];
  locale: Locale;
}

export default function BetaSignupSection({ dict, locale }: BetaSignupSectionProps) {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<ReturnType<typeof contactErrors>>({});
  const submission = usePublicSubmit('/api/leads/beta');

  function handleSubmit() {
    const found = contactErrors({ email, consent }, dict);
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
          <EmailField
            id="beta-email"
            label={dict.fieldEmail}
            error={errors.email}
            value={email}
            onChange={setEmail}
          />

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
