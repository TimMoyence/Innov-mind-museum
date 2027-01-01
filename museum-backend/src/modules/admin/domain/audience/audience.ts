export const AUDIENCE_CHOICES = ['visitor', 'team', 'store_tester', 'automated'] as const;

export type AudienceChoice = (typeof AUDIENCE_CHOICES)[number];

export const AUDIENCES = [...AUDIENCE_CHOICES, 'to_confirm'] as const;

export type Audience = (typeof AUDIENCES)[number];

export type AudienceReasonKind =
  | 'manual'
  | 'role'
  | 'known_account'
  | 'network'
  | 'no_sign'
  | 'unknown_network';

export interface PersonAudience {
  audience: Audience;
  reason: { kind: AudienceReasonKind; network: string | null };
}

export interface KnownTestAccounts {
  automated?: string;
  storeTester?: string;
}

export interface KnownNetworkInput {
  network: string;
  name: string;
  audience: Audience;
}

export interface GuestBurstDTO {
  network: string;
  guests: number;
}

export interface KnownNetworkDTO extends KnownNetworkInput {
  id: number;
  source: 'entered' | 'delivered';
  updatedAt: string;
}
