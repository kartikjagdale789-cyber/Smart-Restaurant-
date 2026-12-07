import { Router } from 'express';
import { PERMISSIONS } from '../config/roles.js';
import * as offerController from '../controllers/offerController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requirePermissions } from '../middleware/rbacMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { createOfferSchema, updateOfferSchema } from '../validators/offerValidator.js';

const router = Router();

router.use(authenticate, requirePermissions(PERMISSIONS.MANAGE_MENU));

router.post('/', validateBody(createOfferSchema), offerController.createOffer);
router.get('/', offerController.listOffers);
router.put('/:id', validateBody(updateOfferSchema), offerController.updateOffer);
router.delete('/:id', offerController.deleteOffer);

export default router;
