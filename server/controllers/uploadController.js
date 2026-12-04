import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';
import slugify from '../utils/slugify.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PRODUCT_UPLOAD_DIR = path.resolve(__dirname, '../uploads/products');
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

const ALLOWED_MIME_MAP = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
};

function hasValidImageMagicBytes(buffer, ext) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;
  if (ext === 'png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (ext === 'jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === 'webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export const uploadProductImageHandler = asyncHandler(async (req, res) => {
  const { fileName = 'product-image', mimeType = '', dataBase64 = '' } = req.body || {};

  let resolvedMime = String(mimeType).trim().toLowerCase();
  let rawBase64 = String(dataBase64).trim();

  const dataUriMatch = rawBase64.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (dataUriMatch) {
    resolvedMime = resolvedMime || dataUriMatch[1].toLowerCase();
    rawBase64 = dataUriMatch[2];
  }

  const ext = ALLOWED_MIME_MAP[resolvedMime];
  if (!ext) {
    throw new AppError(400, 'Only PNG, JPEG, and WebP images are supported.');
  }

  if (!rawBase64) {
    throw new AppError(400, 'Image payload is empty.');
  }

  const fileBuffer = Buffer.from(rawBase64, 'base64');
  if (fileBuffer.length === 0 || fileBuffer.length > MAX_IMAGE_BYTES) {
    throw new AppError(400, 'Image size must be between 1 byte and 2 MB.');
  }

  if (!hasValidImageMagicBytes(fileBuffer, ext)) {
    throw new AppError(400, 'Uploaded file content does not match the declared image format.');
  }

  await fs.mkdir(PRODUCT_UPLOAD_DIR, { recursive: true });

  const baseName = slugify(path.basename(fileName, path.extname(fileName))) || 'product-image';
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const storedFileName = `${uniqueSuffix}-${baseName.slice(0, 48)}.${ext}`;
  const fullPath = path.join(PRODUCT_UPLOAD_DIR, storedFileName);

  await fs.writeFile(fullPath, fileBuffer);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Image uploaded successfully',
    data: {
      imageUrl: `/uploads/products/${storedFileName}`,
      fileName: storedFileName,
      size: fileBuffer.length,
    },
  });
});
