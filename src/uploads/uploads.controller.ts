import {
  Controller,
  Delete,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Express } from 'express';
import { UploadsService } from './uploads.service';
import { authGuardJWT } from '../auth/guards/auth.guard';
import { rolesGuard } from '../auth/guards/auth-roles.guard';
import { Roles } from '../auth/decorators/user-role.decorator';
import { roles } from '../utils/enums';

@Controller('api/uploads')
@UseGuards(authGuardJWT, rolesGuard)
@Roles(roles.ADMIN, roles.TRADER)
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('products')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadProductImage(@UploadedFile() file: Express.Multer.File) {
    return this.uploadsService.saveProductImage(file);
  }

  @Delete('products/:filename')
  deleteProductImage(@Param('filename') filename: string) {
    return this.uploadsService.deleteFile(filename);
  }
}
