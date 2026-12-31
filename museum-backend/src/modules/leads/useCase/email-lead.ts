import { isEmail } from '@musaium/shared';

import { invalidInput } from '@shared/errors/app.error';
import { logger } from '@shared/logger/logger';

import type { ILeadRepository } from '@modules/leads/domain/lead/lead.repository.interface';
import type { LeadDTO } from '@modules/leads/domain/lead/lead.types';
import type { BetaSignupPayload } from '@modules/leads/domain/ports/beta-signup-notifier.port';

export interface EmailLeadInput {
  email: string;
  consent: boolean;
  website?: string;
  fillMs?: number;
  ip?: string;
  requestId?: string;
  userAgent?: string;
}

export function requireConsentedEmail(input: Pick<EmailLeadInput, 'email' | 'consent'>): string {
  if (!input.consent) {
    throw invalidInput('consent must be true');
  }
  const email = input.email.trim().toLowerCase();
  if (!isEmail(email)) {
    throw invalidInput('email must be valid');
  }
  return email;
}

export const toEmailPayload = (
  { website, ip, requestId, userAgent }: EmailLeadInput,
  email: string,
): BetaSignupPayload => ({ email, consent: true, website, ip, requestId, userAgent });

export async function persistLead(
  repository: ILeadRepository,
  lead: Parameters<ILeadRepository['insertPending']>[0],
  requestId: string | undefined,
): Promise<LeadDTO> {
  const saved = await repository.insertPending(lead);
  logger.info('lead_persisted', { requestId, leadId: saved.id, type: lead.type });
  return saved;
}
