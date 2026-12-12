import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { rm } from 'fs/promises';
import { join } from 'path';
import { UploadsService } from './uploads.service';

describe('UploadsService', () => {
  let service: UploadsService;
  const createdFiles: string[] = [];

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [UploadsService],
    }).compile();

    service = module.get(UploadsService);
  });

  afterAll(async () => {
    for (const file of createdFiles) {
      await rm(join(process.cwd(), 'uploads', 'products', file), {
        force: true,
      });
    }
  });

  it('rejects missing file', async () => {
    await expect(service.saveProductImage(undefined)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects unsupported mime types', async () => {
    await expect(
      service.saveProductImage({
        mimetype: 'application/pdf',
        size: 1024,
        buffer: Buffer.from('pdf'),
      } as Express.Multer.File),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects files larger than 5MB', async () => {
    await expect(
      service.saveProductImage({
        mimetype: 'image/png',
        size: 6 * 1024 * 1024,
        buffer: Buffer.from('png'),
      } as Express.Multer.File),
    ).rejects.toThrow(BadRequestException);
  });

  it('saves valid image and rejects path traversal on delete', async () => {
    const saved = await service.saveProductImage({
      mimetype: 'image/png',
      size: 128,
      buffer: Buffer.from('fake-png-bytes'),
    } as Express.Multer.File);

    createdFiles.push(saved.filename);
    expect(saved.url).toBe(`/uploads/products/${saved.filename}`);
    expect(saved.filename).toMatch(/\.png$/);

    await expect(service.deleteFile('../secret.txt')).rejects.toThrow(
      BadRequestException,
    );
  });
});
