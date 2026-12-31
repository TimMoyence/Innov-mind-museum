'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

interface CadreProps {
  locale: string;
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}

export default function Cadre({ locale, header, footer, children }: CadreProps) {
  const admin = /^\/[a-z]{2}\/admin(\/|$)/.test(usePathname());

  return (
    <div lang={locale} className={`flex min-h-screen flex-col ${admin ? '' : 'nuit'}`}>
      {admin ? null : header}
      {children}
      {admin ? null : footer}
    </div>
  );
}
