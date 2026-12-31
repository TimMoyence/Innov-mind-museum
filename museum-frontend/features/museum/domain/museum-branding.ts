import { isHexColor, isHttpsUrl } from '@musaium/shared/museum';

export { pickContrastingTextColor } from '@musaium/shared/museum';

export interface MuseumBranding {
  primaryColor?: string;
  logoUrl?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const parseMuseumBranding = (
  config: Record<string, unknown> | null | undefined,
): MuseumBranding => {
  if (!isRecord(config) || !isRecord(config.branding)) return {};
  const { primaryColor, logoUrl } = config.branding;
  const result: MuseumBranding = {};

  if (typeof primaryColor === 'string' && isHexColor(primaryColor)) {
    result.primaryColor = primaryColor;
  }

  if (typeof logoUrl === 'string' && isHttpsUrl(logoUrl)) {
    result.logoUrl = logoUrl;
  }

  return result;
};
