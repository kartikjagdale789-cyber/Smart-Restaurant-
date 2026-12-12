import { PERMISSIONS, hasPermission } from '../config/roles.js';
import { Attendance } from '../models/Attendance.js';
import { EmployeeActivityLog } from '../models/EmployeeActivityLog.js';
import { Ingredient } from '../models/Ingredient.js';
import { Purchase } from '../models/Purchase.js';
import { Reservation } from '../models/Reservation.js';
import { Restaurant } from '../models/Restaurant.js';
import { StockMovement } from '../models/StockMovement.js';
import { Supplier } from '../models/Supplier.js';
import { User } from '../models/User.js';
import { getDateKeyInTimeZone } from '../utils/timezoneTime.js';
import { roundQty } from '../utils/unitConverter.js';

/**
 * Aggregates live Phase 5 KPIs and recent activity feeds for Admin Overview,
 * strictly respecting each caller's role permissions and restaurantId scope.
 */
export async function getManagementOverview(actor, requestedRestaurantId = null) {
  const restaurantId =
    actor.role === 'super_admin'
      ? requestedRestaurantId || actor.restaurantId?.toString() || null
      : actor.restaurantId?.toString() || null;

  if (!restaurantId) {
    return {
      kpis: {},
      recentStockMovements: [],
      recentPurchases: [],
      recentReservations: [],
      recentEmployeeActivity: [],
    };
  }

  const restaurant = await Restaurant.findById(restaurantId).select('settings.timezone');
  const todayKey = getDateKeyInTimeZone(new Date(), restaurant?.settings?.timezone);

  const canInventory = hasPermission(actor.role, PERMISSIONS.MANAGE_INVENTORY);
  const canSuppliers = hasPermission(actor.role, PERMISSIONS.MANAGE_SUPPLIERS);
  const canEmployees = hasPermission(actor.role, PERMISSIONS.MANAGE_EMPLOYEES);
  const canReservations = hasPermission(actor.role, PERMISSIONS.MANAGE_RESERVATIONS);

  const kpis = {};
  let recentStockMovements = [];
  let recentPurchases = [];
  let recentReservations = [];
  let recentEmployeeActivity = [];

  const tasks = [];

  if (canInventory) {
    tasks.push(
      Promise.all([
        Ingredient.find({ restaurantId }).select(
          'availableQuantity minStockLevel purchasePrice stockStatus isActive'
        ),
        StockMovement.find({ restaurantId })
          .populate('ingredientId', 'name unit')
          .populate('performedBy', 'fullName role')
          .sort({ createdAt: -1 })
          .limit(6),
      ]).then(([allIng, movements]) => {
        const activeIng = allIng.filter((i) => i.isActive);
        kpis.totalIngredients = allIng.length;
        kpis.lowStockItems = activeIng.filter((i) => i.stockStatus === 'LOW_STOCK').length;
        kpis.outOfStockItems = activeIng.filter((i) => i.stockStatus === 'OUT_OF_STOCK').length;
        kpis.totalStockValue = roundQty(
          activeIng.reduce(
            (sum, i) => sum + Number(i.availableQuantity || 0) * Number(i.purchasePrice || 0),
            0
          ),
          2
        );
        recentStockMovements = movements;
      })
    );
  }

  if (canSuppliers) {
    tasks.push(
      Promise.all([
        Supplier.countDocuments({ restaurantId }),
        Purchase.find({ restaurantId })
          .populate('supplierId', 'name')
          .populate('createdBy', 'fullName')
          .sort({ purchaseDate: -1, createdAt: -1 })
          .limit(5),
      ]).then(([supCount, purchases]) => {
        kpis.totalSuppliers = supCount;
        recentPurchases = purchases;
      })
    );
  }

  if (canEmployees) {
    tasks.push(
      Promise.all([
        User.countDocuments({ restaurantId }),
        Attendance.countDocuments({ restaurantId, dateKey: todayKey, status: 'checked_in' }),
        EmployeeActivityLog.find({ restaurantId }).sort({ createdAt: -1 }).limit(6),
      ]).then(([empCount, onDuty, activity]) => {
        kpis.totalEmployees = empCount;
        kpis.onDutyEmployees = onDuty;
        recentEmployeeActivity = activity;
      })
    );
  }

  if (canReservations) {
    tasks.push(
      Promise.all([
        Reservation.countDocuments({
          restaurantId,
          dateKey: todayKey,
          status: { $in: ['PENDING', 'CONFIRMED'] },
        }),
        Reservation.find({ restaurantId })
          .populate('tableId', 'tableNumber section')
          .sort({ dateKey: -1, startAt: 1 })
          .limit(6),
      ]).then(([todayResCount, reservations]) => {
        kpis.todaysReservations = todayResCount;
        recentReservations = reservations;
      })
    );
  }

  await Promise.all(tasks);

  return {
    todayKey,
    kpis,
    recentStockMovements,
    recentPurchases,
    recentReservations,
    recentEmployeeActivity,
  };
}
