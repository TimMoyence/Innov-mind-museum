import { auditService, AUDIT_ADMIN_AUDIENCE_CHOSEN } from '@shared/audit';
import { notFound } from '@shared/errors/app.error';

import type { AudienceChoice, PersonAudience } from '@modules/admin/domain/audience/audience';
import type { IAudienceRepository } from '@modules/admin/domain/audience/audience.repository.interface';
import type { Actor } from '@modules/admin/useCase/audience/knownNetworks.useCase';

export class ChooseAudienceUseCase {
  constructor(private readonly audiences: IAudienceRepository) {}

  async execute(
    personId: number,
    choice: AudienceChoice | null,
    actor: Actor,
  ): Promise<PersonAudience> {
    const changed = await this.audiences.choose(personId, choice);
    const person = changed && (await this.audiences.find(personId));
    if (!person) throw notFound('User not found');
    if (changed.previous !== choice) {
      await auditService.logActorAction({
        ...actor,
        action: AUDIT_ADMIN_AUDIENCE_CHOSEN,
        targetType: 'user',
        targetId: String(personId),
        metadata: { from: changed.previous, to: choice },
      });
    }
    return person;
  }
}
