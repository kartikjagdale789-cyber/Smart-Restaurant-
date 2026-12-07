import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as categoryController from '../controllers/categoryController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  createCategorySchema,
  updateCategorySchema,
} from '../validators/categoryValidator.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.MANAGE_MENU));

router.post('/', validateBody(createCategorySchema), categoryController.createCategory);
router.get('/', categoryController.listCategories);
router.put('/:id', validateBody(updateCategorySchema), categoryController.updateCategory);
router.delete('/:id', categoryController.deleteCategory);

export default router;
