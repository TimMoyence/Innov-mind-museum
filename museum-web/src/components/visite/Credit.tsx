import type { Artwork } from '@/content/artworks';
import type { Locale } from '@/lib/i18n';

const COPY = {
  fr: { photo: 'Photo', publicDomain: 'domaine public' },
  en: { photo: 'Photo', publicDomain: 'public domain' },
};

export default function Credit({ artwork, locale }: { artwork: Artwork; locale: Locale }) {
  const copy = COPY[locale];
  const { commonsFile, photo } = artwork;
  const file = encodeURIComponent(commonsFile.replaceAll(' ', '_'));

  return (
    <p className="text-sm text-text-muted">
      {photo ? `${copy.photo} ${photo.author}, ` : `${copy.publicDomain}, `}
      {photo ? (
        <>
          <a className="underline" href={photo.licenseUrl}>
            {photo.license}
          </a>
          {', '}
        </>
      ) : null}
      <a className="underline" href={`https://commons.wikimedia.org/wiki/File:${file}`}>
        Wikimedia Commons
      </a>
    </p>
  );
}
