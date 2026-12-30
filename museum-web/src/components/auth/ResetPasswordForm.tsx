'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { charCount, clampChars, TEXT_LIMITS } from '@musaium/shared/validation';
import { apiPost } from '@/lib/api';
import type { Dictionary, Locale } from '@/lib/i18n';
import { AuthTitle } from '@/components/auth/AuthTitle';

interface ResetPasswordFormProps {
  dict: Dictionary['resetPassword'];
  locale: Locale;
}

function ResetPasswordFormInner({ dict, locale }: ResetPasswordFormProps) {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  if (!token) {
    return (
      <div className="flex min-h-[80svh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl bg-surface-elevated p-8 text-center">
          <div className="mb-4 text-4xl">🔗</div>
          <h1 className="text-xl font-bold text-primary-700">{dict.invalidToken}</h1>
          <Link
            href={`/${locale}/admin/login`}
            className="mt-6 inline-block text-sm font-medium text-primary-600 hover:text-primary-700 underline underline-offset-2"
          >
            {dict.backToLogin}
          </Link>
        </div>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className="flex min-h-[80svh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl bg-surface-elevated p-8 text-center">
          <div className="mb-4 text-4xl">✓</div>
          <h1 className="text-xl font-bold text-primary-700">{dict.success}</h1>
          <p className="mt-2 text-sm text-text-secondary">{dict.successHint}</p>
          <Link
            href={`/${locale}/admin/login`}
            className="mt-6 inline-block text-sm font-medium text-primary-600 hover:text-primary-700 underline underline-offset-2"
          >
            {dict.backToLogin}
          </Link>
        </div>
      </div>
    );
  }

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');

    if (charCount(newPassword) < TEXT_LIMITS.password.min) {
      setError(dict.passwordTooShort.replace('{min}', String(TEXT_LIMITS.password.min)));
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(dict.passwordMismatch);
      return;
    }

    setIsLoading(true);
    try {
      await apiPost('/api/auth/reset-password', { token, newPassword });
      setIsSuccess(true);
    } catch {
      setError(dict.error);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex min-h-[80svh] items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl bg-surface-elevated p-8">
        <AuthTitle title={dict.title} />

        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-5"
        >
          <div>
            <label htmlFor="new-password" className="sr-only">
              {dict.newPassword}
            </label>
            <input
              id="new-password"
              type="password"
              required
              autoComplete="new-password"
              placeholder={dict.newPassword}
              value={newPassword}
              onChange={(e) => {
                setNewPassword(clampChars(e.target.value, TEXT_LIMITS.password.max));
              }}
              className="champ"
            />
          </div>
          <div>
            <label htmlFor="confirm-password" className="sr-only">
              {dict.confirmPassword}
            </label>
            <input
              id="confirm-password"
              type="password"
              required
              autoComplete="new-password"
              placeholder={dict.confirmPassword}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(clampChars(e.target.value, TEXT_LIMITS.password.max));
              }}
              className="champ"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-4 py-2 text-center text-sm text-red-600">
              {error}
            </p>
          )}

          <button type="submit" className="bouton w-full" disabled={isLoading}>
            {isLoading ? '...' : dict.submit}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link
            href={`/${locale}/admin/login`}
            className="text-sm font-medium text-primary-600 hover:text-primary-700 underline underline-offset-2"
          >
            {dict.backToLogin}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordForm({ dict, locale }: ResetPasswordFormProps) {
  return (
    <Suspense>
      <ResetPasswordFormInner dict={dict} locale={locale} />
    </Suspense>
  );
}
