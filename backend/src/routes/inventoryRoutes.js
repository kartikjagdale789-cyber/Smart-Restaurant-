import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as inventoryController from '../controllers/inventoryController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  createIngredientSchema,
  stockAdjustmentSchema,
  stockInSchema,
  stockOutSchema,
  toggleIngredientStatusSchema,
  updateIngredientSchema,
  wastageSchema,
} from '../validators/inventoryValidator.js';

const router = Router();

router.use(authenticate);

// Role-scoped Admin Management Overview widget endpoint
router.get(
  '/management-overview',
  requirePermissions(PERMISSIONS.VIEW_OVERVIEW),
  inventoryController.getDashboardOverview
);

router.use(requirePermissions(PERMISSIONS.MANAGE_INVENTORY));

router.get('/alerts', inventoryController.getStockAlerts);
router.get('/movements', inventoryController.listStockMovements);

router.get('/', inventoryController.listIngredients);
router.post('/', validateBody(createIngredientSchema), inventoryController.createIngredient);
router.get('/:id', inventoryController.getIngredientById);
router.put('/:id', validateBody(updateIngredientSchema), inventoryController.updateIngredient);
router.patch(
  '/:id/status',
  validateBody(toggleIngredientStatusSchema),
  inventoryController.toggleIngredientStatus
);
router.delete('/:id', inventoryController.deleteIngredient);

router.get('/:id/history', inventoryController.getIngredientHistory);
router.post('/:id/stock-in', validateBody(stockInSchema), inventoryController.stockIn);
router.post('/:id/stock-out', validateBody(stockOutSchema), inventoryController.stockOut);
router.post('/:id/adjustment', validateBody(stockAdjustmentSchema), inventoryController.adjustStock);
router.post('/:id/wastage', validateBody(wastageSchema), inventoryController.recordWastage);

export default router;
