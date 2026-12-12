import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CategoriesService } from './categories.service';
import { Category } from './category.entity';

describe('CategoriesService', () => {
  let service: CategoriesService;
  let repo: {
    find: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    repo = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(<T>(v: T) => v),
      save: jest.fn(<T extends object>(v: T) =>
        Promise.resolve({ id: 1, ...v }),
      ),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: getRepositoryToken(Category), useValue: repo },
      ],
    }).compile();

    service = module.get(CategoriesService);
  });

  it('auto-generates slug from category name and stores SEO fields on create', async () => {
    const parent = { id: 10, name: 'Tech', slug: 'tech' };
    repo.findOne.mockResolvedValue(parent);

    const result = await service.create({
      name: 'Consumer Electronics!',
      metaTitle: 'Best Electronics',
      parentId: 10,
    });

    expect(result.slug).toBe('consumer-electronics');
    expect(result.metaTitle).toBe('Best Electronics');
    expect(result.parent).toEqual(parent);
    expect(repo.save).toHaveBeenCalled();
  });

  it('prevents setting a category as its own parent', async () => {
    repo.findOne.mockResolvedValue({ id: 5, name: 'Audio', slug: 'audio' });

    await expect(service.update(5, { parentId: 5 })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('throws ConflictException on duplicate name or slug', async () => {
    repo.save.mockRejectedValue({ code: '23505' });

    await expect(service.create({ name: 'Books' })).rejects.toThrow(
      ConflictException,
    );
  });

  it('throws NotFoundException when category does not exist', async () => {
    repo.findOne.mockResolvedValue(null);
    await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
  });

  it('updates and removes a category', async () => {
    const category = { id: 1, name: 'Books', slug: 'books', description: null };
    repo.findOne.mockResolvedValue(category);

    const updated = await service.update(1, { description: 'All books' });
    expect(updated.description).toBe('All books');

    const removed = await service.remove(1);
    expect(repo.remove).toHaveBeenCalledWith(category);
    expect(removed).toEqual({ message: 'Category deleted successfully' });
  });
});
