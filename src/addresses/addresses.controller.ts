import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AddressesService } from './addresses.service';
import { CreateAddressDto } from './dtos/create-address.dto';
import { UpdateAddressDto } from './dtos/update-address.dto';
import { authGuardJWT } from '../auth/guards/auth.guard';
import { currentUser } from '../Users/decorators/current-user.decorator';
import type { JWTPayload } from '../Users/decorators/current-user.decorator';

@Controller('api/addresses')
@UseGuards(authGuardJWT)
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  @Get()
  findAll(@currentUser() payload: JWTPayload) {
    return this.addressesService.findAllForUser(payload.Id);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @currentUser() payload: JWTPayload,
  ) {
    return this.addressesService.findOneForUser(id, payload.Id);
  }

  @Post()
  create(
    @Body() dto: CreateAddressDto,
    @currentUser() payload: JWTPayload,
  ) {
    return this.addressesService.create(payload.Id, dto);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAddressDto,
    @currentUser() payload: JWTPayload,
  ) {
    return this.addressesService.update(id, payload.Id, dto);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @currentUser() payload: JWTPayload,
  ) {
    return this.addressesService.remove(id, payload.Id);
  }
}
