export interface ImageProfile {
  maxDimensionPx: number;
  format: 'webp' | 'jpeg';
  quality: number;
}

export interface CompressionDecision {
  upload: ImageProfile;
}

type CompressionMode = 'low' | 'normal';

export function resolveCompressionMode(args: {
  resolved: 'low' | 'normal';
  preference: 'auto' | 'low' | 'normal';
  metered: boolean;
}): CompressionMode {
  if (args.resolved === 'low') return 'low';
  if (args.preference === 'auto' && args.metered) return 'low';
  return 'normal';
}

const UPLOAD_PROFILES: Record<CompressionMode, ImageProfile> = {
  normal: { maxDimensionPx: 1600, format: 'jpeg', quality: 0.72 },
  low: { maxDimensionPx: 1024, format: 'webp', quality: 0.6 },
};

export const decideCompression = (mode: CompressionMode): CompressionDecision => ({
  upload: UPLOAD_PROFILES[mode],
});
