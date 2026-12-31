import { deliverLead } from '@modules/leads/useCase/deliver-lead';
import {
  persistLead,
  requireConsentedEmail,
  toEmailPayload,
  type EmailLeadInput,
} from '@modules/leads/useCase/email-lead';
import { logger } from '@shared/logger/logger';
import { screenSubmission } from '@shared/validation/screen-submission';

import type { ILeadRepository } from '@modules/leads/domain/lead/lead.repository.interface';
import type { BetaSignupNotifier } from '@modules/leads/domain/ports/beta-signup-notifier.port';

export class SubmitBetaSignupUseCase {
  constructor(
    private readonly notifier: BetaSignupNotifier,
    private readonly repository: ILeadRepository,
  ) {}

  async execute(input: EmailLeadInput): Promise<void> {
    const email = requireConsentedEmail(input);

    if (screenSubmission(input, 'beta_signup') === 'bot') return;

    logger.info('beta_signup_submitted', {
      requestId: input.requestId,
      honeypotTriggered: false,
    });

    const payload = toEmailPayload(input, email);

    const lead = await persistLead(
      this.repository,
      { type: 'beta', payload, dedupKey: null },
      input.requestId,
    );

    await deliverLead({
      repository: this.repository,
      lead,
      send: () => this.notifier.subscribe(payload),
    });
  }
}
