import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as recipeController from '../controllers/recipeController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { createRecipeSchema, updateRecipeSchema } from '../validators/recipeValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', requirePermissions(PERMISSIONS.VIEW_RECIPES), recipeController.listRecipes);
router.get('/:id', requirePermissions(PERMISSIONS.VIEW_RECIPES), recipeController.getRecipeById);

router.post(
  '/',
  requirePermissions(PERMISSIONS.MANAGE_RECIPES),
  validateBody(createRecipeSchema),
  recipeController.createRecipe
);
router.put(
  '/:id',
  requirePermissions(PERMISSIONS.MANAGE_RECIPES),
  validateBody(updateRecipeSchema),
  recipeController.updateRecipe
);
router.delete(
  '/:id',
  requirePermissions(PERMISSIONS.MANAGE_RECIPES),
  recipeController.deleteRecipe
);

export default router;
