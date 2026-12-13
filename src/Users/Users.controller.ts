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
import { UsersService } from './Users.service';
import { UpdateUserDTO } from './DTOs/update-user-dto';
import {
  AdminCreateUserDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
} from './DTOs/admin-access.dto';
import { authGuardJWT } from '../auth/guards/auth.guard';
import { Roles } from '../auth/decorators/user-role.decorator';
import { roles } from '../utils/enums';
import { rolesGuard } from '../auth/guards/auth-roles.guard';
import { currentUser } from './decorators/current-user.decorator';
import type { JWTPayload } from './decorators/current-user.decorator';

@Controller()
export class UsersController {
  constructor(private readonly userService: UsersService) {}

  // GET: ~/api/users
  @Roles(roles.ADMIN)
  @UseGuards(authGuardJWT, rolesGuard)
  @Get('/api/users')
  public async getAllUsers() {
    const users = await this.userService.getAll();
    return users;
  }

  @Roles(roles.ADMIN)
  @UseGuards(authGuardJWT, rolesGuard)
  @Post('/api/users/admin-create')
  public async adminCreateUser(@Body() dto: AdminCreateUserDto) {
    return this.userService.adminCreateUser(dto);
  }

  @Roles(roles.ADMIN)
  @UseGuards(authGuardJWT, rolesGuard)
  @Patch('/api/users/:id/role')
  public async updateUserRole(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserRoleDto,
    @currentUser() payload: JWTPayload,
  ) {
    return this.userService.updateUserRole(id, dto.userType, payload.Id);
  }

  @Roles(roles.ADMIN)
  @UseGuards(authGuardJWT, rolesGuard)
  @Patch('/api/users/:id/status')
  public async updateUserStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserStatusDto,
    @currentUser() payload: JWTPayload,
  ) {
    return this.userService.updateUserStatus(id, dto.isActive, payload.Id);
  }

  /**
   * get user info by JWT token
   * @param payload
   * @returns user object with all information but password
   */
  @Get('/api/users/user')
  @UseGuards(authGuardJWT)
  public async getUserById(@currentUser() payload: JWTPayload) {
    const id: number = payload.Id;
    const user = await this.userService.getOneBy(id);
    return user;
  }

  /**
   * Update user info
   * @param body user data fields wanted to be updated
   * @returns
   */
  @UseGuards(authGuardJWT)
  @Patch('/api/users/')
  public async updateUser(
    @Body() body: UpdateUserDTO,
    @currentUser() payload: JWTPayload,
  ) {
    const id = payload.Id;
    return await this.userService.update(body, id);
  }

  @UseGuards(authGuardJWT)
  @Delete('/api/users')
  public async deleteUser(@currentUser() payload: JWTPayload) {
    const id = payload.Id;
    const { alreadyDeleted } = await this.userService.delete(id);
    if (alreadyDeleted) {
      return { message: 'This user is already deleted' };
    }
    return { message: 'User deleted successfully' };
  }
}
