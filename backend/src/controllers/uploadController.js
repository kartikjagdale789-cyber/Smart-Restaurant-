import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';

const uploadDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, uploadDir);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}${ext}`;
    cb(null, safeName);
  },
});

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

export const uploadImageMiddleware = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      return cb(new AppError('Only JPEG, PNG, WEBP, and GIF images are allowed.', 400));
    }
    cb(null, true);
  },
}).single('image');

export function handleImageUpload(req, res) {
  if (!req.file) {
    throw new AppError('Please select an image file to upload.', 400);
  }
  const relativePath = `/uploads/${req.file.filename}`;
  const fullUrl = `${req.protocol}://${req.get('host')}${relativePath}`;

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Image uploaded successfully.',
    data: {
      url: fullUrl,
      path: relativePath,
      filename: req.file.filename,
    },
  });
}
