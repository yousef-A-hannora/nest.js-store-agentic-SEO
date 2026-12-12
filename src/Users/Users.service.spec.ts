import { HttpException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { UsersService } from './Users.service';
import { User } from './user.entity';
import { UpdateUserDTO } from './DTOs/update-user-dto';

describe('UsersService', () => {
  let service: UsersService;
  let userRepo: {
    find: jest.Mock;
    findOne: jest.Mock;
    findOneBy: jest.Mock;
    save: jest.Mock;
    preload: jest.Mock;
  };

  beforeEach(async () => {
    userRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      findOneBy: jest.fn(),
      save: jest.fn(<T>(v: T) => Promise.resolve(v)),
      preload: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: userRepo },
      ],
    }).compile();

    service = module.get(UsersService);
  });

  it('filters out soft-deleted users in getAll', async () => {
    userRepo.find.mockResolvedValue([]);
    await service.getAll();
    expect(userRepo.find).toHaveBeenCalledWith({
      where: { isDeleted: false },
      relations: { product: true, review: true },
    });
  });

  it('rejects password updates through update()', async () => {
    await expect(
      service.update(
        { password: 'newpassword' } as unknown as UpdateUserDTO,
        1,
      ),
    ).rejects.toThrow(HttpException);
  });

  it('distinguishes first soft-delete from already-deleted user', async () => {
    const activeUser = { id: 1, isDeleted: false };
    userRepo.findOneBy.mockResolvedValueOnce(activeUser);

    const first = await service.delete(1);
    expect(first.alreadyDeleted).toBe(false);
    expect(first.user.isDeleted).toBe(true);

    userRepo.findOneBy.mockResolvedValueOnce({ id: 1, isDeleted: true });
    const second = await service.delete(1);
    expect(second.alreadyDeleted).toBe(true);
  });
});
