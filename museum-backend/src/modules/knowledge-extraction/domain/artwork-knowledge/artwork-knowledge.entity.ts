import {
  Column,
  CreateDateColumn,
  Entity,
  ForeignKey,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { Museum } from '@modules/museum/domain/museum/museum.entity';

@Entity({ name: 'artwork_knowledge' })
@Index('IDX_artwork_knowledge_title_artist_locale', ['title', 'artist', 'locale'], {
  unique: true,
})
@Index('IDX_artwork_knowledge_museum_id', ['museumId'])
export class ArtworkKnowledge {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 500 })
  title!: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  artist!: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  period!: string | null;

  @Column({ type: 'varchar', length: 10 })
  locale!: string;

  @Column({ type: 'uuid', nullable: true, name: 'room_id' })
  roomId?: string | null;

  @ForeignKey(() => Museum, { name: 'FK_artwork_knowledge_museum_id', onDelete: 'SET NULL' })
  @Column({ type: 'integer', nullable: true, name: 'museum_id' })
  museumId?: number | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
