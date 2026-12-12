import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './authRoutes.js';
import billingRoutes from './billingRoutes.js';
import categoryRoutes from './categoryRoutes.js';
import customerRoutes from './customerRoutes.js';
import employeeRoutes from './employeeRoutes.js';
import inventoryRoutes from './inventoryRoutes.js';
import kitchenRoutes from './kitchenRoutes.js';
import menuRoutes from './menuRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import offerRoutes from './offerRoutes.js';
import paymentRoutes from './paymentRoutes.js';
import posRoutes from './posRoutes.js';
import purchaseRoutes from './purchaseRoutes.js';
import recipeRoutes from './recipeRoutes.js';
import refundRoutes from './refundRoutes.js';
import reportRoutes from './reportRoutes.js';
import reservationRoutes from './reservationRoutes.js';
import restaurantRoutes from './restaurantRoutes.js';
import roleRoutes from './roleRoutes.js';
import staffOrderRoutes from './staffOrderRoutes.js';
import supplierRoutes from './supplierRoutes.js';
import tableRoutes from './tableRoutes.js';
import uploadRoutes from './uploadRoutes.js';
import userRoutes from './userRoutes.js';

const router = Router();

router.get('/health', (_req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbStatus = dbState === 1 ? 'connected' : 'disconnected';

  res.status(200).json({
    success: true,
    message: 'RestaurantOS API is running',
    data: {
      service: 'restaurantos-backend',
      phase: 5,
      database: dbStatus,
      timestamp: new Date().toISOString(),
    },
  });
});

router.use('/auth', authRoutes);
router.use('/restaurants', restaurantRoutes);
router.use('/users', userRoutes);
router.use('/roles', roleRoutes);
router.use('/categories', categoryRoutes);
router.use('/menu', menuRoutes);
router.use('/offers', offerRoutes);
router.use('/tables', tableRoutes);
router.use('/customer', customerRoutes);
router.use('/uploads', uploadRoutes);
router.use('/staff/orders', staffOrderRoutes);
router.use('/kitchen', kitchenRoutes);
router.use('/notifications', notificationRoutes);
router.use('/pos', posRoutes);
router.use('/billing', billingRoutes);
router.use('/payments', paymentRoutes);
router.use('/refunds', refundRoutes);
router.use('/reports', reportRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/recipes', recipeRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/purchases', purchaseRoutes);
router.use('/employees', employeeRoutes);
router.use('/reservations', reservationRoutes);

export default router;
