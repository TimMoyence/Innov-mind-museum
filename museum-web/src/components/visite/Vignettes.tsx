import Image from 'next/image';
import Link from 'next/link';

import type { Artwork } from '@/content/artworks';
import type { Locale } from '@/lib/i18n';

interface VignettesProps {
  artworks: readonly Artwork[];
  locale: Locale;
}

export default function Vignettes({ artworks, locale }: VignettesProps) {
  return (
    <ul className="columns-2 gap-4 sm:gap-8 lg:columns-3">
      {artworks.map(({ id, title, artist, date, size: [width, height] }, index) => (
        <li key={id} className="mb-10 break-inside-avoid sm:mb-14">
          <Link href={`/${locale}/oeuvres/${id}`} className="group block">
            <Image
              src={`/images/oeuvres/${id}.webp`}
              alt=""
              width={width}
              height={height}
              sizes="(min-width: 1024px) 30vw, 46vw"
              priority={index < 3}
              className="h-auto w-full"
            />
            <strong className="mt-4 block font-semibold underline-offset-4 group-hover:underline sm:text-lg">
              {title[locale]}
            </strong>
            <span className="text-sm text-text-secondary sm:text-base">
              {artist[locale]}, {date[locale]}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
