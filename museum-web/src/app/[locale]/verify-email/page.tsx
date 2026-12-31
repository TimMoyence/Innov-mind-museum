import { getDictionary, resolveLocale } from '@/lib/i18n';
import VerifyEmailForm from '@/components/auth/VerifyEmailForm';

interface VerifyEmailPageProps {
  params: Promise<{ locale: string }>;
}

export default async function VerifyEmailPage({ params }: VerifyEmailPageProps) {
  const { locale: rawLocale } = await params;
  const locale = resolveLocale(rawLocale);
  const dict = await getDictionary(locale);

  return <VerifyEmailForm locale={locale} dict={dict.verifyEmail} />;
}
