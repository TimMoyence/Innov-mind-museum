import { ChatSession } from '@modules/chat/domain/session/chatSession.entity';
import { Museum } from '@modules/museum/domain/museum/museum.entity';

import type { IReviewSessionLookup } from '@modules/review/domain/ports/review-session-lookup.port';
import type { DataSource, Repository } from 'typeorm';

export class ChatSessionLookupAdapter implements IReviewSessionLookup {
  private readonly repo: Repository<ChatSession>;

  constructor(dataSource: DataSource) {
    this.repo = dataSource.getRepository(ChatSession);
  }

  async findSessionMuseum(
    sessionId: string,
    userId: number,
  ): Promise<{ museumId: number | null } | null> {
    const row = await this.repo
      .createQueryBuilder('s')
      .leftJoin(Museum, 'm', 'm.id = s.museumId')
      .select('m.id', 'museumId')
      .where('s.id = :sessionId', { sessionId })
      .andWhere('s.userId = :userId', { userId })
      .andWhere('s.archivedAt IS NULL')
      .getRawOne<{ museumId: number | null }>();

    return row ?? null;
  }
}
