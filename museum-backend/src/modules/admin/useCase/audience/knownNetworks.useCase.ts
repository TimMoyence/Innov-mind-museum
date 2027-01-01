import { parseNetwork } from '@modules/admin/domain/audience/network-range';
import {
  auditService,
  AUDIT_ADMIN_NETWORK_REMOVED,
  AUDIT_ADMIN_NETWORK_SAVED,
  type LogActorActionInput,
} from '@shared/audit';
import { notFound } from '@shared/errors/app.error';
import { errorMessage } from '@shared/errors/error-message';
import { logger } from '@shared/logger/logger';
import { captureAnonymousMessage } from '@shared/observability/sentry';
import { countToday, hashIp } from '@shared/rate-limit/daily-count';

import type {
  GuestBurstDTO,
  KnownNetworkDTO,
  KnownNetworkInput,
} from '@modules/admin/domain/audience/audience';
import type { IKnownNetworkRepository } from '@modules/admin/domain/audience/audience.repository.interface';

export type Actor = Pick<LogActorActionInput, 'actorId' | 'ip' | 'requestId'>;

export class KnownNetworksUseCase {
  constructor(private readonly networks: IKnownNetworkRepository) {}

  async list(): Promise<KnownNetworkDTO[]> {
    return await this.networks.list();
  }

  async guestBursts(): Promise<GuestBurstDTO[]> {
    return await this.networks.guestBursts();
  }

  async signalGuestBurst(ip: string): Promise<void> {
    try {
      const burst = (await this.networks.guestBursts(ip)).at(0);
      if (!burst) return;
      const signalled = await countToday(`guest-burst:${hashIp(burst.network)}`);
      if (signalled === 1) captureAnonymousMessage('guest_burst');
    } catch (error) {
      logger.warn('guest_burst_unread', { error: errorMessage(error) });
    }
  }

  async save(
    input: Omit<KnownNetworkInput, 'network'> & { network?: unknown },
    actor: Actor,
  ): Promise<KnownNetworkDTO> {
    const saved = await this.networks.save({ ...input, network: parseNetwork(input.network) });
    await this.trace(AUDIT_ADMIN_NETWORK_SAVED, saved.id, saved, actor);
    return saved;
  }

  async remove(id: number, actor: Actor): Promise<void> {
    const removed = await this.networks.remove(id);
    if (!removed) throw notFound('Network not found');
    await this.trace(AUDIT_ADMIN_NETWORK_REMOVED, id, removed, actor);
  }

  private async trace(
    action: string,
    id: number,
    { audience }: KnownNetworkInput,
    actor: Actor,
  ): Promise<void> {
    await auditService.logActorAction({
      ...actor,
      action,
      targetType: 'known_network',
      targetId: String(id),
      metadata: { audience },
    });
  }
}
