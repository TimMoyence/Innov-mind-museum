import { notFound } from '@shared/errors/app.error';

import type { AdminPersonDTO, IPeopleRepository } from '@modules/admin/domain/people/people';

interface GetUserByIdInput {
  userId: number;
  withNetworkNames?: boolean;
}

export class GetUserByIdUseCase {
  constructor(private readonly people: IPeopleRepository) {}

  async execute(input: GetUserByIdInput): Promise<AdminPersonDTO> {
    const user = await this.people.find(input.userId, input.withNetworkNames);
    if (!user) {
      throw notFound('User not found');
    }
    return user;
  }
}
