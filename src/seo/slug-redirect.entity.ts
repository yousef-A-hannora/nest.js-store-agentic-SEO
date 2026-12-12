import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'slug_redirects' })
export class SlugRedirect {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 30, default: 'product' })
  entityType: string;

  @Column({ type: 'varchar', length: 160, unique: true })
  oldSlug: string;

  @Column({ type: 'varchar', length: 160 })
  newSlug: string;

  @Column({ type: 'int', default: 301 })
  statusCode: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
