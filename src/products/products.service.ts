import {
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UpdateProductDTO } from './dtos/update-product.dto';
import { CreateProductDTO } from './dtos/create-product.dto';
import { QueryProductsDTO } from './dtos/query-products.dto';
import { ProductEntity } from './product.entity';
import { Category } from '../categories/category.entity';
import { Review } from '../Reviews/reviews.entity';
import { User } from '../Users/user.entity';
import { roles } from '../utils/enums';
import type { JWTPayload } from '../Users/decorators/current-user.decorator';
import { invalidateCacheByPrefix } from '../utils/redis';
import { SeoService } from '../seo/seo.service';

@Injectable()
export class productService {
  constructor(
    @InjectRepository(ProductEntity)
    private readonly ProductsRepo: Repository<ProductEntity>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(Review)
    private readonly reviewRepo: Repository<Review>,
    private readonly seoService: SeoService,
  ) {}

  private toSlug(text: string): string {
    const clean = text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    return clean || 'product';
  }

  private async generateUniqueSlug(
    input: string,
    excludeProductId?: number,
  ): Promise<string> {
    const base = this.toSlug(input);
    let candidate = base;
    let counter = 2;

    while (true) {
      const existing = await this.ProductsRepo.findOne({
        where: { slug: candidate },
      });
      if (!existing || existing.id === excludeProductId) {
        return candidate;
      }
      candidate = `${base}-${counter}`;
      counter += 1;
    }
  }

  private assertOwnershipOrAdmin(product: ProductEntity, user: JWTPayload) {
    if (user.role !== roles.ADMIN && product.creator?.id !== user.Id) {
      throw new ForbiddenException(
        'You do not have permission to modify this product',
      );
    }
  }

  private async formatProductWithSeo(product: ProductEntity) {
    const reviews = await this.reviewRepo.find({
      where: { product: { id: product.id } },
    });
    const reviewCount = reviews.length;
    const averageRating =
      reviewCount > 0
        ? Number(
            (
              reviews.reduce((sum, r) => sum + Number(r.rating), 0) /
              reviewCount
            ).toFixed(2),
          )
        : 0;

    return {
      ...product,
      averageRating,
      reviewCount,
      seo: this.seoService.buildProductSeoMetadata(product),
      structuredData: this.seoService.buildProductStructuredData(product, {
        averageRating,
        reviewCount,
      }),
    };
  }

  public async getAll(query: QueryProductsDTO = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const sortBy = query.sortBy ?? 'createdAt';
    const sortOrder = query.sortOrder ?? 'DESC';

    const qb = this.ProductsRepo.createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .where('product.isActive = :isActive', { isActive: true });

    if (query.search) {
      qb.andWhere(
        '(product.title ILIKE :search OR product.description ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    if (query.categoryId !== undefined) {
      qb.andWhere('category.id = :categoryId', {
        categoryId: query.categoryId,
      });
    }

    if (query.categorySlug) {
      qb.andWhere('category.slug = :categorySlug', {
        categorySlug: query.categorySlug,
      });
    }

    if (query.minPrice !== undefined) {
      qb.andWhere('product.price >= :minPrice', { minPrice: query.minPrice });
    }

    if (query.maxPrice !== undefined) {
      qb.andWhere('product.price <= :maxPrice', { maxPrice: query.maxPrice });
    }

    if (query.inStock) {
      qb.andWhere('product.stock > 0');
    }

    qb.orderBy(`product.${sortBy}`, sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages,
      },
    };
  }

  public async getOneBy(id: number) {
    const product = await this.ProductsRepo.findOne({
      where: { id },
      relations: { category: { parent: true } },
    });
    if (!product) {
      throw new HttpException('Product not found', 404);
    }

    return this.formatProductWithSeo(product);
  }

  public async getOneBySlug(slug: string) {
    const product = await this.ProductsRepo.findOne({
      where: { slug },
      relations: { category: { parent: true } },
    });
    if (product) {
      return this.formatProductWithSeo(product);
    }

    const redirect = await this.seoService.findRedirectOrNull(slug);
    if (redirect) {
      const target = await this.ProductsRepo.findOne({
        where: { slug: redirect.newSlug },
        relations: { category: { parent: true } },
      });
      if (target) {
        return {
          redirected: true,
          statusCode: redirect.statusCode,
          oldSlug: slug,
          newSlug: redirect.newSlug,
          product: await this.formatProductWithSeo(target),
        };
      }
    }

    throw new NotFoundException('Product not found');
  }

  public async getProductReviews(id: number) {
    const product = await this.ProductsRepo.findOne({ where: { id } });
    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const reviews = await this.reviewRepo.find({
      where: { product: { id } },
      relations: { user: true },
      order: { createdAt: 'DESC' },
    });

    const reviewCount = reviews.length;
    const averageRating =
      reviewCount > 0
        ? Number(
            (
              reviews.reduce((sum, r) => sum + Number(r.rating), 0) /
              reviewCount
            ).toFixed(2),
          )
        : 0;

    return {
      productId: id,
      averageRating,
      reviewCount,
      reviews,
    };
  }

  public async create(createProductDTO: CreateProductDTO, userId: number) {
    const { categoryId, slug, priceValidUntil, ...rest } = createProductDTO;
    let category: Category | null = null;

    if (categoryId !== undefined) {
      category = await this.categoryRepo.findOne({ where: { id: categoryId } });
      if (!category) {
        throw new NotFoundException('Category not found');
      }
    }

    const resolvedSlug = await this.generateUniqueSlug(
      slug ?? createProductDTO.title,
    );

    const newProduct = this.ProductsRepo.create({
      ...rest,
      priceValidUntil: priceValidUntil ? new Date(priceValidUntil) : null,
      slug: resolvedSlug,
      category,
      creator: { id: userId } as User,
    });
    const saved = await this.ProductsRepo.save(newProduct);
    await invalidateCacheByPrefix('products:');
    return saved;
  }

  public async Update(
    UpdateProductDTO: UpdateProductDTO,
    id: number,
    user: JWTPayload,
  ) {
    const product = await this.ProductsRepo.findOne({
      where: { id },
      relations: { category: true, creator: true },
    });
    if (!product) {
      throw new NotFoundException('Product not found');
    }
    this.assertOwnershipOrAdmin(product, user);

    const { categoryId, slug, priceValidUntil, ...rest } = UpdateProductDTO;
    if (categoryId !== undefined) {
      const category = await this.categoryRepo.findOne({
        where: { id: categoryId },
      });
      if (!category) {
        throw new NotFoundException('Category not found');
      }
      product.category = category;
    }

    const previousSlug = product.slug;
    let nextSlug: string | null = null;
    if (slug !== undefined) {
      nextSlug = await this.generateUniqueSlug(slug, id);
      product.slug = nextSlug;
    }

    Object.assign(product, rest);
    if (priceValidUntil !== undefined) {
      product.priceValidUntil = new Date(priceValidUntil);
    }

    await this.ProductsRepo.save(product);
    if (previousSlug && nextSlug && previousSlug !== nextSlug) {
      await this.seoService.recordSlugRedirect(previousSlug, nextSlug);
    }
    await invalidateCacheByPrefix('products:');
    return { message: 'object updated' };
  }

  public async Delete(id: number, user: JWTPayload) {
    const product = await this.ProductsRepo.findOne({
      where: { id },
      relations: { creator: true },
    });
    if (!product) {
      throw new HttpException('Product not found', 404);
    }
    this.assertOwnershipOrAdmin(product, user);

    await this.ProductsRepo.remove(product);
    await invalidateCacheByPrefix('products:');

    return { message: 'object deleted' };
  }
}
