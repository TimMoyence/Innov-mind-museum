export const SANITIZE_MAX_LEN = 64;

const ZERO_WIDTH_AND_CONTROL_RE = /[\u200B-\u200D\u2060\uFEFF\u00AD\p{Cc}]/gu;

const FORBIDDEN_RE = /[^A-Za-z0-9._-]/g;

const ANGLE_BRACKET_RE = /[<>]/;

export function sanitizeCartelCode(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const normalised = raw.normalize('NFKC');
  const stripped = normalised.replace(ZERO_WIDTH_AND_CONTROL_RE, '');
  const angleIndex = stripped.search(ANGLE_BRACKET_RE);
  const truncated = angleIndex === -1 ? stripped : stripped.slice(0, angleIndex);
  const filtered = truncated.replace(FORBIDDEN_RE, '');
  const trimmed = filtered.trim();
  if (trimmed.length === 0) return null;
  return trimmed.slice(0, SANITIZE_MAX_LEN);
}

const UUID_V4 = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';

const DEEPLINK_RE = new RegExp(
  `^musaium://museum/(${UUID_V4})/artwork/(${UUID_V4})(?:\\?room=(${UUID_V4}))?$`,
  'i',
);

export interface MusaiumDeeplink {
  readonly museumId: string;
  readonly artworkId: string;
  readonly roomId: string | null;
}

export function parseMusaiumDeeplink(raw: string): MusaiumDeeplink | null {
  if (typeof raw !== 'string') return null;
  const [, museumId, artworkId, roomId = null] = DEEPLINK_RE.exec(raw.trim()) ?? [];
  return museumId && artworkId ? { museumId, artworkId, roomId } : null;
}
