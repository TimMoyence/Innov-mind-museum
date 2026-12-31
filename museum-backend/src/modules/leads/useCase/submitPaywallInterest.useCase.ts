import { deliverLead } from '@modules/leads/useCase/deliver-lead';
import {
  persistLead,
  requireConsentedEmail,
  toEmailPayload,
  type EmailLeadInput,
} from '@modules/leads/useCase/email-lead';
import { logger } from '@shared/logger/logger';
import { extractEmailDomain } from '@shared/pii/extractEmailDomain';
import { screenSubmission } from '@shared/validation/screen-submission';

import type { ILeadRepository } from '@modules/leads/domain/lead/lead.repository.interface';
import type {
  BetaSignupNotifier,
  BetaSignupOutcome,
  BetaSignupPayload,
} from '@modules/leads/domain/ports/beta-signup-notifier.port';

export class SubmitPaywallInterestUseCase {
  constructor(
    private readonly notifier: BetaSignupNotifier,
    private readonly repository: ILeadRepository,
  ) {}

  async execute(input: EmailLeadInput): Promise<void> {
    const email = requireConsentedEmail(input);

    if (screenSubmission(input, 'paywall_interest') === 'bot') return;

    const payload: BetaSignupPayload = {
      ...toEmailPayload(input, email),
      source: 'paywall_premium_interest',
    };

    const lead = await persistLead(
      this.repository,
      { type: 'paywall', payload, dedupKey: null },
      input.requestId,
    );

    const emailDomain = extractEmailDomain(email);

    const delivery = await deliverLead({
      repository: this.repository,
      lead,
      send: () => this.notifier.subscribe(payload),
      failureContext: { emailDomain },
    });
    if (delivery.delivered) {
      const { outcome } = delivery;
      const brevoOutcome: BetaSignupOutcome | 'unknown' =
        outcome && 'outcome' in outcome ? outcome.outcome : 'unknown';
      logger.info('paywall_email_captured', {
        requestId: input.requestId,
        emailDomain,
        brevoOutcome,
      });
    }
  }
}
