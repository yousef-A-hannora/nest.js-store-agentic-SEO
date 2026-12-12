import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Address } from './address.entity';
import { AddressesService } from './addresses.service';

describe('AddressesService', () => {
  let service: AddressesService;
  let repo: {
    find: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    update: jest.Mock;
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
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AddressesService,
        { provide: getRepositoryToken(Address), useValue: repo },
      ],
    }).compile();

    service = module.get(AddressesService);
  });

  it('lists addresses for the given user', async () => {
    const list = [{ id: 1, street: '123 Main St' }];
    repo.find.mockResolvedValue(list);

    const result = await service.findAllForUser(5);
    expect(result).toEqual(list);
    expect(repo.find).toHaveBeenCalledWith({
      where: { user: { id: 5 } },
      order: { isDefault: 'DESC', createdAt: 'DESC' },
    });
  });

  it('throws NotFoundException when address is missing or owned by another user', async () => {
    repo.findOne.mockResolvedValue(null);
    await expect(service.findOneForUser(99, 5)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('clears previous default addresses when creating a new default address', async () => {
    await service.create(5, {
      recipientName: 'Alice',
      phone: '1234567',
      street: '10 Nile St',
      city: 'Cairo',
      country: 'Egypt',
      postalCode: '11511',
      isDefault: true,
    });

    expect(repo.update).toHaveBeenCalledWith(
      { user: { id: 5 } },
      { isDefault: false },
    );
    expect(repo.save).toHaveBeenCalled();
  });

  it('updates and deletes an owned address', async () => {
    const addr = { id: 2, city: 'Cairo' };
    repo.findOne.mockResolvedValue(addr);
    repo.save.mockResolvedValue({ ...addr, city: 'Alexandria' });

    const updated = await service.update(2, 5, { city: 'Alexandria' });
    expect(updated.city).toBe('Alexandria');

    const removed = await service.remove(2, 5);
    expect(repo.remove).toHaveBeenCalledWith(updated);
    expect(removed).toEqual({ message: 'Address deleted successfully' });
  });
});
