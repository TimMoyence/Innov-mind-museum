import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

import type { ArtworkFacts, MuseumFacts } from './web-page.types';

@Entity({ name: 'web_page' })
@Index('IDX_web_page_names', { synchronize: false })
export class WebPage {
  @PrimaryColumn({ type: 'varchar', length: 2048 })
  url!: string;

  @Column({ type: 'text', array: true, default: [] })
  aliases!: string[];

  @Column({ type: 'text', array: true, default: [] })
  artworkNames!: string[];

  @Column({ type: 'text', array: true, default: [] })
  artistNames!: string[];

  @Column({ type: 'text', array: true, default: [] })
  museumNames!: string[];

  @Column({ type: 'timestamptz', nullable: true })
  readAt!: Date | null;

  @Column({ type: 'timestamptz' })
  attemptedAt!: Date;

  @Column({ type: 'jsonb', nullable: true })
  artwork!: ArtworkFacts | null;

  @Column({ type: 'jsonb', nullable: true })
  museum!: MuseumFacts | null;
}
