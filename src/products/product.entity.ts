import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { Review } from '../Reviews/reviews.entity';
import { User } from '../Users/user.entity';
import { Category } from '../categories/category.entity';
import { ProductCondition, SeoStatus } from '../utils/enums';
import type { ProductFaq, ProductImage } from '../seo/seo.types';

@Entity({ name: 'products' })
export class ProductEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  title: string;

  @Column()
  description: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  shortDescription: string | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: {
      to: (value: number) => value,
      from: (value: string | number) => Number(value),
    },
  })
  price: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
    transformer: {
      to: (value: number | null) => value,
      from: (value: string | number | null) =>
        value === null || value === undefined ? null : Number(value),
    },
  })
  compareAtPrice: number | null;

  @Column({ type: 'varchar', length: 10, default: 'USD' })
  currency: string;

  @Column({ type: 'int', default: 0 })
  stock: number;

  @Column({ type: 'varchar', length: 64, nullable: true, unique: true })
  sku: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  gtin: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  brand: string | null;

  @Column({
    type: 'enum',
    enum: ProductCondition,
    default: ProductCondition.NEW,
  })
  condition: ProductCondition;

  @Column({ type: 'varchar', length: 140, nullable: true, unique: true })
  slug: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'varchar', length: 500, nullable: true })
  thumbnailUrl: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  thumbnailAlt: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  images: ProductImage[];

  @Column({ type: 'jsonb', default: () => "'{}'" })
  specifications: Record<string, string>;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  faqs: ProductFaq[];

  @Column({ type: 'varchar', length: 70, nullable: true })
  metaTitle: string | null;

  @Column({ type: 'varchar', length: 170, nullable: true })
  metaDescription: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  focusKeyword: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  keywords: string[];

  @Column({ type: 'varchar', length: 500, nullable: true })
  canonicalUrl: string | null;

  @Column({ type: 'varchar', length: 50, default: 'index, follow' })
  robots: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  ogTitle: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  ogDescription: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  ogImage: string | null;

  @Column({
    type: 'enum',
    enum: SeoStatus,
    default: SeoStatus.PENDING,
  })
  seoStatus: SeoStatus;

  @Column({ type: 'timestamp', nullable: true })
  seoLastOptimizedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  seoScore: number | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  seoAuditNotes: string[];

  @Column({ type: 'varchar', length: 20, nullable: true })
  targetLocale: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  targetCountry: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  highlights: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  useCases: string[];

  @Column({ type: 'varchar', length: 140, nullable: true })
  h1Title: string | null;

  @Column({ type: 'timestamp', nullable: true })
  priceValidUntil: Date | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  relatedProductIds: number[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Review, (review) => review.product)
  review: Review[];

  @ManyToOne(() => User, (user) => user.product)
  creator: User;

  @ManyToOne(() => Category, (category) => category.products, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  category: Category | null;
}
