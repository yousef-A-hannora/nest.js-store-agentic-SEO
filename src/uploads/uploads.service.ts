import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { basename, join } from 'path';

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export interface UploadedImageResult {
  url: string;
  filename: string;
  mimetype: string;
  size: number;
}

@Injectable()
export class UploadsService {
  private readonly productsUploadDir = join(
    process.cwd(),
    'uploads',
    'products',
  );

  async saveProductImage(
    file: Express.Multer.File | undefined,
  ): Promise<UploadedImageResult> {
    if (!file) {
      throw new BadRequestException('Image file is required');
    }

    const ext = ALLOWED_MIME_TYPES[file.mimetype];
    if (!ext) {
      throw new BadRequestException(
        'Unsupported file type. Allowed types: image/jpeg, image/png, image/webp',
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('File size exceeds 5MB limit');
    }

    await mkdir(this.productsUploadDir, { recursive: true });
    const filename = `${Date.now()}-${randomBytes(8).toString('hex')}.${ext}`;
    const targetPath = join(this.productsUploadDir, filename);

    await writeFile(targetPath, file.buffer);

    return {
      url: `/uploads/products/${filename}`,
      filename,
      mimetype: file.mimetype,
      size: file.size,
    };
  }

  async deleteFile(filename: string): Promise<{ message: string }> {
    const safeName = basename(filename);
    if (!safeName || safeName !== filename) {
      throw new BadRequestException('Invalid filename');
    }

    const targetPath = join(this.productsUploadDir, safeName);
    await unlink(targetPath).catch(() => undefined);
    return { message: 'File deleted successfully' };
  }
}
