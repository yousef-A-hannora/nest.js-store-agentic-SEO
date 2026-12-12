import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from './category.entity';
import { CreateCategoryDto } from './dtos/create-category.dto';
import { UpdateCategoryDto } from './dtos/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
  ) {}

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }

  async findAll(): Promise<Category[]> {
    return this.categoryRepo.find({
      relations: { parent: true },
      order: { name: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Category> {
    const category = await this.categoryRepo.findOne({
      where: { id },
      relations: { parent: true },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  async findBySlug(slug: string): Promise<Category> {
    const category = await this.categoryRepo.findOne({
      where: { slug },
      relations: { parent: true },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  async create(dto: CreateCategoryDto): Promise<Category> {
    const slug = dto.slug ? this.slugify(dto.slug) : this.slugify(dto.name);
    let parent: Category | null = null;

    if (dto.parentId !== undefined) {
      parent = await this.categoryRepo.findOne({ where: { id: dto.parentId } });
      if (!parent) {
        throw new NotFoundException('Parent category not found');
      }
    }

    const category = this.categoryRepo.create({
      name: dto.name,
      slug,
      description: dto.description ?? null,
      metaTitle: dto.metaTitle ?? null,
      metaDescription: dto.metaDescription ?? null,
      ogImage: dto.ogImage ?? null,
      robots: dto.robots ?? 'index, follow',
      parent,
    });

    try {
      return await this.categoryRepo.save(category);
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === '23505') {
        throw new ConflictException(
          'Category with this name or slug already exists',
        );
      }
      throw err;
    }
  }

  async update(id: number, dto: UpdateCategoryDto): Promise<Category> {
    const category = await this.findOne(id);
    if (dto.name !== undefined) {
      category.name = dto.name;
    }
    if (dto.slug !== undefined) {
      category.slug = this.slugify(dto.slug);
    }
    if (dto.description !== undefined) {
      category.description = dto.description;
    }
    if (dto.metaTitle !== undefined) {
      category.metaTitle = dto.metaTitle;
    }
    if (dto.metaDescription !== undefined) {
      category.metaDescription = dto.metaDescription;
    }
    if (dto.ogImage !== undefined) {
      category.ogImage = dto.ogImage;
    }
    if (dto.robots !== undefined) {
      category.robots = dto.robots;
    }
    if (dto.parentId !== undefined) {
      if (dto.parentId === id) {
        throw new BadRequestException('Category cannot be its own parent');
      }
      const parent = await this.categoryRepo.findOne({
        where: { id: dto.parentId },
      });
      if (!parent) {
        throw new NotFoundException('Parent category not found');
      }
      category.parent = parent;
    }

    try {
      return await this.categoryRepo.save(category);
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === '23505') {
        throw new ConflictException(
          'Category with this name or slug already exists',
        );
      }
      throw err;
    }
  }

  async remove(id: number): Promise<{ message: string }> {
    const category = await this.findOne(id);
    await this.categoryRepo.remove(category);
    return { message: 'Category deleted successfully' };
  }
}
