import { Router } from 'express';
import { getRolesMatrix } from '../controllers/roleController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', authenticate, getRolesMatrix);

export default router;
