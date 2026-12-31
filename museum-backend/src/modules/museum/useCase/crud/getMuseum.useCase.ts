import { Museum } from '@modules/museum/domain/museum/museum.entity';
import { notFound } from '@shared/errors/app.error';

import type { IMuseumRepository } from '@modules/museum/domain/museum/museum.repository.interface';

export class GetMuseumUseCase {
  constructor(private readonly repository: IMuseumRepository) {}

  async execute(idOrSlug: string): Promise<Museum> {
    const isNumeric = /^\d+$/.test(idOrSlug);
    const museum = isNumeric
      ? await this.repository.findById(Number(idOrSlug))
      : await this.repository.findBySlug(idOrSlug);
    if (!museum?.isActive) throw notFound('Museum not found');
    const { branding } = museum.config;
    return Object.assign(new Museum(), museum, {
      config: branding === undefined ? {} : { branding },
    });
  }
}
