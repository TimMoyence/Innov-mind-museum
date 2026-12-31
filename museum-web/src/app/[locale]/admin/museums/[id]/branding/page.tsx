'use client';

import { useAdminDict } from '@/lib/admin-dictionary';
import Image from 'next/image';
import { useState, type SyntheticEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiPut } from '@/lib/api';
import { useFetchData } from '@/lib/hooks/useFetchData';
import type { MuseumBranding, MuseumDTO } from '@/lib/admin-types';
import { isHexColor, isHttpsUrl, pickContrastingTextColor } from '@musaium/shared/museum';
import { AlertBanner } from '@/components/ui/AlertBanner';
import { FormFieldError } from '@/components/forms/FormFieldError';
import Button from '@/components/ui/Button';

function asBranding(config: Record<string, unknown> | undefined): MuseumBranding {
  if (!config) return {};
  const raw = config.branding;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as MuseumBranding;
  }
  return {};
}

type BrandingErrors = Partial<Record<keyof MuseumBranding, string>>;

interface BrandingFieldsProps {
  branding: MuseumBranding;
  errors: BrandingErrors;
  onChange: (key: keyof MuseumBranding, value: string) => void;
}

function BrandingFields({
  branding: { primaryColor, logoUrl },
  errors,
  onChange,
}: BrandingFieldsProps) {
  const { fields } = useAdminDict().museumBrandingPage;
  return (
    <>
      <div>
        <label htmlFor="b-primaryColor" className="block text-sm font-medium text-gray-700">
          {fields.primary}
        </label>
        <div className="mt-1 flex items-center gap-2">
          <input
            id="b-primaryColor"
            type="color"
            value={primaryColor ?? '#000000'}
            onChange={(e) => {
              onChange('primaryColor', e.target.value);
            }}
            className="h-9 w-12 cursor-pointer rounded border border-gray-300"
          />
          <input
            type="text"
            value={primaryColor ?? ''}
            onChange={(e) => {
              onChange('primaryColor', e.target.value);
            }}
            placeholder="#000000"
            className="block w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            aria-label={fields.primaryHex}
          />
        </div>
        <FormFieldError error={errors.primaryColor} />
      </div>

      <div>
        <label htmlFor="b-logo" className="block text-sm font-medium text-gray-700">
          {fields.logoUrl}
        </label>
        <input
          id="b-logo"
          type="url"
          value={logoUrl ?? ''}
          onChange={(e) => {
            onChange('logoUrl', e.target.value);
          }}
          placeholder="https://cdn.musaium.com/museums/louvre/logo.svg"
          className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        <p className="mt-1 text-xs text-gray-500">{fields.logoHint}</p>
        <FormFieldError error={errors.logoUrl} />
      </div>
    </>
  );
}

interface BrandingPreviewProps {
  branding: MuseumBranding;
  name: string;
  label: string;
}

function BrandingPreview({
  branding: { primaryColor, logoUrl },
  name,
  label,
}: BrandingPreviewProps) {
  if (!(primaryColor ?? logoUrl)) return null;
  const color = primaryColor && isHexColor(primaryColor) ? primaryColor : '#ffffff';
  return (
    <fieldset aria-label={label} className="rounded-md border border-gray-200 bg-gray-50 p-4">
      <legend className="px-2 text-xs font-medium uppercase tracking-wider text-gray-500">
        {label}
      </legend>
      <div
        className="flex items-center gap-3 rounded p-3"
        style={{ backgroundColor: color, color: pickContrastingTextColor(color) }}
      >
        {logoUrl && (
          <Image
            src={logoUrl}
            alt={`${name} logo`}
            width={128}
            height={32}
            unoptimized
            className="h-8 w-auto"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        )}
        <span className="text-sm font-semibold">{name}</span>
      </div>
    </fieldset>
  );
}

interface ListMuseumsResponse {
  museums: MuseumDTO[];
}

export default function MuseumBrandingPage() {
  const adminDict = useAdminDict();
  const copy = adminDict.museumBrandingPage;
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [branding, setBranding] = useState<MuseumBranding>({});
  const [saving, setSaving] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<BrandingErrors>({});

  const {
    data: museum,
    loading,
    error,
    refetch: load,
  } = useFetchData<MuseumDTO | null>(id ? '/api/museums' : null, {
    deps: [id],
    parseData: (raw) =>
      (raw as ListMuseumsResponse).museums.find((listed) => String(listed.id) === id) ?? null,
    errorFallback: copy.errorLoad,
  });
  const combinedError = error ?? mutationError;

  const [syncedMuseum, setSyncedMuseum] = useState<MuseumDTO | null>(null);
  if (museum && museum !== syncedMuseum) {
    setSyncedMuseum(museum);
    setBranding(asBranding(museum.config));
  }

  function update<K extends keyof MuseumBranding>(key: K, value: MuseumBranding[K]) {
    setBranding((prev) => ({ ...prev, [key]: value }));
    setSuccess(null);
  }

  function validate(): BrandingErrors {
    const next: BrandingErrors = {};
    if (branding.primaryColor && !isHexColor(branding.primaryColor)) {
      next.primaryColor = copy.errors.primaryColor;
    }
    if (branding.logoUrl && !isHttpsUrl(branding.logoUrl)) {
      next.logoUrl = copy.errors.logoUrl;
    }
    return next;
  }

  async function handleSave(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!museum) return;
    const v = validate();
    setFieldErrors(v);
    if (Object.keys(v).length > 0) return;

    setSaving(true);
    setMutationError(null);
    setSuccess(null);
    try {
      const nextConfig: Record<string, unknown> = {
        ...museum.config,
        branding: pruneEmpty(branding),
      };
      await apiPut(`/api/museums/${museum.id}`, {
        config: nextConfig,
      });
      void load();
      setSuccess(copy.saved);
    } catch {
      setMutationError(copy.errorSave);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-gray-600">{copy.loading}</p>;
  }
  if (combinedError && !museum) {
    return <AlertBanner variant="error" message={combinedError} />;
  }
  if (!museum) {
    return <p className="text-sm text-gray-600">{copy.notFound}</p>;
  }

  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <header>
        <Link href="../../museums" className="text-sm text-blue-600 hover:underline">
          {copy.back}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-gray-900">
          {copy.title} — {museum.name}
        </h1>
        <p className="mt-1 text-sm text-gray-600">{copy.subtitle}</p>
      </header>

      <AlertBanner variant="error" message={combinedError} />
      <AlertBanner variant="success" message={success} />

      <form
        onSubmit={(e) => {
          void handleSave(e);
        }}
        className="space-y-5"
        noValidate
      >
        <BrandingFields branding={branding} errors={fieldErrors} onChange={update} />

        <BrandingPreview branding={branding} name={museum.name} label={copy.preview} />

        <div className="flex justify-end gap-3 pt-4">
          <Link
            href="../../museums"
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            {adminDict.common.cancel}
          </Link>
          <Button type="submit" variant="primary" size="sm" disabled={saving}>
            {saving ? copy.save.pending : copy.save.idle}
          </Button>
        </div>
      </form>
    </section>
  );
}

function pruneEmpty(b: MuseumBranding): MuseumBranding {
  const out: MuseumBranding = {};
  if (b.primaryColor) out.primaryColor = b.primaryColor;
  if (b.logoUrl) out.logoUrl = b.logoUrl;
  return out;
}
