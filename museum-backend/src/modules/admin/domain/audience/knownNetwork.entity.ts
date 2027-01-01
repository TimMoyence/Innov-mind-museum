import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import type { Audience } from './audience';

@Entity({ name: 'known_networks' })
@Check(
  'CHK_known_networks_audience',
  `"audience" IN ('visitor','team','store_tester','automated','to_confirm')`,
)
@Check('CHK_known_networks_source', `"source" IN ('entered','delivered','github')`)
@Index('UQ_known_networks_entered', ['network'], { unique: true, where: `"source" <> 'github'` })
@Index('UQ_known_networks_github', ['network'], { unique: true, where: `"source" = 'github'` })
@Index('IDX_known_networks_range', { synchronize: false })
export class KnownNetwork {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'cidr' })
  network!: string;

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  @Column({ type: 'varchar', length: 16 })
  audience!: Audience;

  @Column({ type: 'varchar', length: 16 })
  source!: 'entered' | 'delivered' | 'github';

  @Column({ type: 'timestamptz', nullable: true, name: 'retired_at' })
  retiredAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'updated_at' })
  updatedAt!: Date;
}
