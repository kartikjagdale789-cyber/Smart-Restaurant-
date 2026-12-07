import { Router } from 'express';
import { PERMISSIONS, ROLES } from '../config/roles.js';
import * as restaurantController from '../controllers/restaurantController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles, requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  createRestaurantSchema,
  updateRestaurantSchema,
} from '../validators/restaurantValidator.js';

const router = Router();

router.use(authenticate);

// '/my' must be registered before '/:id'
router.get('/my', restaurantController.getMyRestaurant);
router.get('/', requirePermissions(PERMISSIONS.VIEW_RESTAURANT), restaurantController.listRestaurants);
router.post(
  '/',
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER),
  validateBody(createRestaurantSchema),
  restaurantController.createRestaurant
);
router.get('/:id', requirePermissions(PERMISSIONS.VIEW_RESTAURANT), restaurantController.getRestaurantById);
router.put(
  '/:id',
  authorizeRoles(ROLES.SUPER_ADMIN, ROLES.RESTAURANT_OWNER),
  validateBody(updateRestaurantSchema),
  restaurantController.updateRestaurant
);

export default router;
