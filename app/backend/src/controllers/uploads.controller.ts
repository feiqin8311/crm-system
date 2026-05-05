import { Body, Controller, Post } from '@nestjs/common';
import { mkdir, writeFile } from 'fs/promises';
import { join, extname } from 'path';
import { randomUUID } from 'crypto';

type UploadBody = {
  fileName?: string;
  contentType?: string;
  dataBase64?: string;
};

@Controller('uploads')
export class UploadsController {
  @Post('product-image')
  async uploadProductImage(@Body() body: UploadBody) {
    const fileName = String(body.fileName || '').trim();
    const dataBase64 = String(body.dataBase64 || '').trim();
    const contentType = String(body.contentType || '').trim().toLowerCase();

    if (!fileName || !dataBase64 || !contentType.startsWith('image/')) {
      throw new Error('Invalid image upload payload.');
    }

    const uploadsDir = join(process.cwd(), '..', 'data', 'uploads', 'products');
    await mkdir(uploadsDir, { recursive: true });

    const rawExt = extname(fileName).toLowerCase();
    const ext = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(rawExt)
      ? rawExt
      : (contentType === 'image/png' ? '.png' : contentType === 'image/webp' ? '.webp' : '.jpg');

    const savedName = `${randomUUID()}${ext}`;
    const targetPath = join(uploadsDir, savedName);
    await writeFile(targetPath, Buffer.from(dataBase64, 'base64'));

    return {
      path: `uploads/products/${savedName}`
    };
  }
}
