import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import { handleImageUpload, uploadImageMiddleware } from '../controllers/uploadController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';

const router = Router();

router.post(
  '/image',
  authenticate,
  requirePermissions(PERMISSIONS.MANAGE_MENU),
  uploadImageMiddleware,
  handleImageUpload
);

export default router;
