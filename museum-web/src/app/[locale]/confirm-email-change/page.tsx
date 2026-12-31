import { getDictionary, resolveLocale } from '@/lib/i18n';
import ConfirmEmailChangeForm from '@/components/auth/ConfirmEmailChangeForm';

interface ConfirmEmailChangePageProps {
  params: Promise<{ locale: string }>;
}

export default async function ConfirmEmailChangePage({ params }: ConfirmEmailChangePageProps) {
  const { locale: rawLocale } = await params;
  const locale = resolveLocale(rawLocale);
  const dict = await getDictionary(locale);

  return <ConfirmEmailChangeForm locale={locale} dict={dict.confirmEmailChange} />;
}
