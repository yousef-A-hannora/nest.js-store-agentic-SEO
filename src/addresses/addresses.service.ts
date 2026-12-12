import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Address } from './address.entity';
import { CreateAddressDto } from './dtos/create-address.dto';
import { UpdateAddressDto } from './dtos/update-address.dto';
import { User } from '../Users/user.entity';

@Injectable()
export class AddressesService {
  constructor(
    @InjectRepository(Address)
    private readonly addressRepo: Repository<Address>,
  ) {}

  async findAllForUser(userId: number): Promise<Address[]> {
    return this.addressRepo.find({
      where: { user: { id: userId } },
      order: { isDefault: 'DESC', createdAt: 'DESC' },
    });
  }

  async findOneForUser(id: number, userId: number): Promise<Address> {
    const address = await this.addressRepo.findOne({
      where: { id, user: { id: userId } },
    });
    if (!address) {
      throw new NotFoundException('Address not found');
    }
    return address;
  }

  async create(userId: number, dto: CreateAddressDto): Promise<Address> {
    if (dto.isDefault) {
      await this.addressRepo.update(
        { user: { id: userId } },
        { isDefault: false },
      );
    }

    const address = this.addressRepo.create({
      ...dto,
      user: { id: userId } as User,
    });
    return this.addressRepo.save(address);
  }

  async update(
    id: number,
    userId: number,
    dto: UpdateAddressDto,
  ): Promise<Address> {
    const address = await this.findOneForUser(id, userId);

    if (dto.isDefault) {
      await this.addressRepo.update(
        { user: { id: userId } },
        { isDefault: false },
      );
    }

    Object.assign(address, dto);
    return this.addressRepo.save(address);
  }

  async remove(id: number, userId: number): Promise<{ message: string }> {
    const address = await this.findOneForUser(id, userId);
    await this.addressRepo.remove(address);
    return { message: 'Address deleted successfully' };
  }
}
