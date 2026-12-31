'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import type { Dictionary, Locale } from '@/lib/i18n';

interface HeaderProps {
  dict: Dictionary['nav'];
  locale: Locale;
}

export default function Header({ dict, locale }: HeaderProps) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [open, setOpen] = useState(false);
  const other: Locale = locale === 'fr' ? 'en' : 'fr';
  const twin = `/${other}${pathname.slice(3)}${search ? `?${search}` : ''}`;

  const links = [
    { href: `/${locale}`, label: dict.visit },
    { href: `/${locale}/oeuvres`, label: dict.artworks },
    { href: `/${locale}/b2b`, label: dict.museums },
    { href: twin, label: other.toUpperCase(), hrefLang: other, 'aria-label': dict.switchTo },
    {
      href: `/${locale}#telecharger`,
      label: dict.download,
      className: 'justify-center rounded-full bg-text-primary px-5 font-semibold text-surface',
    },
  ];

  return (
    <header className="sticky top-0 z-50 bg-gradient-to-b from-surface from-70% to-transparent">
      <div className="mx-auto flex min-h-18 max-w-[96rem] items-center justify-between px-5 lg:px-16">
        <Link
          href={`/${locale}`}
          className="flex min-h-11 items-center text-xl font-semibold tracking-tight"
        >
          Musaium
        </Link>
        <button
          type="button"
          className="min-h-11 px-2 font-medium md:hidden"
          aria-expanded={open}
          aria-controls="menu"
          onClick={() => {
            setOpen(!open);
          }}
        >
          {open ? dict.close : dict.menu}
        </button>
        <nav
          id="menu"
          aria-label={dict.label}
          className={`${open ? 'flex' : 'hidden'} absolute inset-x-0 top-full flex-col gap-1 border-y border-primary-200 bg-surface p-5 md:static md:flex md:flex-row md:items-center md:gap-7 md:border-0 md:bg-transparent md:p-0 [&>a]:flex [&>a]:min-h-11 [&>a]:items-center`}
        >
          {links.map(({ label, ...link }) => (
            <Link
              key={link.href}
              {...link}
              onClick={() => {
                setOpen(false);
              }}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
