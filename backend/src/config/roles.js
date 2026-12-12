/**
 * Canonical role keys and RBAC permission matrix for RestaurantOS.
 */
export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  RESTAURANT_OWNER: 'restaurant_owner',
  MANAGER: 'manager',
  WAITER: 'waiter',
  CASHIER: 'cashier',
  KITCHEN_STAFF: 'kitchen_staff',
  INVENTORY_MANAGER: 'inventory_manager',
});

export const ALL_ROLES = Object.values(ROLES);

export const ROLE_LABELS = Object.freeze({
  [ROLES.SUPER_ADMIN]: 'Super Admin',
  [ROLES.RESTAURANT_OWNER]: 'Restaurant Owner',
  [ROLES.MANAGER]: 'Manager',
  [ROLES.WAITER]: 'Waiter',
  [ROLES.CASHIER]: 'Cashier',
  [ROLES.KITCHEN_STAFF]: 'Kitchen Staff',
  [ROLES.INVENTORY_MANAGER]: 'Inventory Manager',
});

export const ROLE_DESCRIPTIONS = Object.freeze({
  [ROLES.SUPER_ADMIN]: 'Platform-wide administrator across all restaurants and system configurations.',
  [ROLES.RESTAURANT_OWNER]: 'Full ownership of a restaurant, staff accounts, settings, and business operations.',
  [ROLES.MANAGER]: 'Manages day-to-day restaurant operations, floor staff, and service workflows.',
  [ROLES.WAITER]: 'Verifies customer QR orders, manages tables, and serves ready dishes.',
  [ROLES.CASHIER]: 'Operates POS billing, handles cash/UPI/online payments, and issues invoices.',
  [ROLES.KITCHEN_STAFF]: 'Operates the Kitchen Display System (KDS) and updates dish preparation status.',
  [ROLES.INVENTORY_MANAGER]: 'Manages ingredients, suppliers, stock levels, wastage, and dish recipes.',
});

/**
 * Numeric privilege rank used to prevent privilege escalation across roles.
 */
export const ROLE_RANK = Object.freeze({
  [ROLES.SUPER_ADMIN]: 100,
  [ROLES.RESTAURANT_OWNER]: 80,
  [ROLES.MANAGER]: 60,
  [ROLES.CASHIER]: 40,
  [ROLES.INVENTORY_MANAGER]: 40,
  [ROLES.WAITER]: 30,
  [ROLES.KITCHEN_STAFF]: 30,
});

export const PERMISSIONS = Object.freeze({
  VIEW_OVERVIEW: 'view_overview',
  MANAGE_ALL_RESTAURANTS: 'manage_all_restaurants',
  CREATE_RESTAURANT: 'create_restaurant',
  VIEW_RESTAURANT: 'view_restaurant',
  UPDATE_RESTAURANT: 'update_restaurant',
  MANAGE_SETTINGS: 'manage_settings',
  VIEW_USERS: 'view_users',
  CREATE_USERS: 'create_users',
  UPDATE_USERS: 'update_users',
  TOGGLE_USER_STATUS: 'toggle_user_status',
  VIEW_ROLES: 'view_roles',
  // Phase 2-6 permission keys
  MANAGE_MENU: 'manage_menu',
  MANAGE_TABLES: 'manage_tables',
  VERIFY_ORDERS: 'verify_orders',
  VIEW_STAFF_ORDERS: 'view_staff_orders',
  MANAGE_STATIONS: 'manage_stations',
  OPERATE_KDS: 'operate_kds',
  MANAGE_PRIORITY: 'manage_priority',
  VIEW_NOTIFICATIONS: 'view_notifications',
  OPERATE_POS: 'operate_pos',
  APPLY_DISCOUNT: 'apply_discount',
  PROCESS_REFUND: 'process_refund',
  VIEW_SALES_REPORTS: 'view_sales_reports',
  MANAGE_INVENTORY: 'manage_inventory',
  VIEW_RECIPES: 'view_recipes',
  MANAGE_RECIPES: 'manage_recipes',
  MANAGE_SUPPLIERS: 'manage_suppliers',
  MANAGE_EMPLOYEES: 'manage_employees',
  SELF_ATTENDANCE: 'self_attendance',
  MANAGE_RESERVATIONS: 'manage_reservations',
  VIEW_ANALYTICS: 'view_analytics',
});

export const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.SUPER_ADMIN]: Object.values(PERMISSIONS),
  [ROLES.RESTAURANT_OWNER]: [
    PERMISSIONS.VIEW_OVERVIEW,
    PERMISSIONS.CREATE_RESTAURANT,
    PERMISSIONS.VIEW_RESTAURANT,
    PERMISSIONS.UPDATE_RESTAURANT,
    PERMISSIONS.MANAGE_SETTINGS,
    PERMISSIONS.VIEW_USERS,
    PERMISSIONS.CREATE_USERS,
    PERMISSIONS.UPDATE_USERS,
    PERMISSIONS.TOGGLE_USER_STATUS,
    PERMISSIONS.VIEW_ROLES,
    PERMISSIONS.MANAGE_MENU,
    PERMISSIONS.MANAGE_TABLES,
    PERMISSIONS.VERIFY_ORDERS,
    PERMISSIONS.VIEW_STAFF_ORDERS,
    PERMISSIONS.MANAGE_STATIONS,
    PERMISSIONS.OPERATE_KDS,
    PERMISSIONS.MANAGE_PRIORITY,
    PERMISSIONS.VIEW_NOTIFICATIONS,
    PERMISSIONS.OPERATE_POS,
    PERMISSIONS.APPLY_DISCOUNT,
    PERMISSIONS.PROCESS_REFUND,
    PERMISSIONS.VIEW_SALES_REPORTS,
    PERMISSIONS.MANAGE_INVENTORY,
    PERMISSIONS.VIEW_RECIPES,
    PERMISSIONS.MANAGE_RECIPES,
    PERMISSIONS.MANAGE_SUPPLIERS,
    PERMISSIONS.MANAGE_EMPLOYEES,
    PERMISSIONS.SELF_ATTENDANCE,
    PERMISSIONS.MANAGE_RESERVATIONS,
    PERMISSIONS.VIEW_ANALYTICS,
  ],
  [ROLES.MANAGER]: [
    PERMISSIONS.VIEW_OVERVIEW,
    PERMISSIONS.VIEW_RESTAURANT,
    PERMISSIONS.VIEW_USERS,
    PERMISSIONS.CREATE_USERS,
    PERMISSIONS.UPDATE_USERS,
    PERMISSIONS.TOGGLE_USER_STATUS,
    PERMISSIONS.VIEW_ROLES,
    PERMISSIONS.MANAGE_MENU,
    PERMISSIONS.MANAGE_TABLES,
    PERMISSIONS.VERIFY_ORDERS,
    PERMISSIONS.VIEW_STAFF_ORDERS,
    PERMISSIONS.MANAGE_STATIONS,
    PERMISSIONS.OPERATE_KDS,
    PERMISSIONS.MANAGE_PRIORITY,
    PERMISSIONS.VIEW_NOTIFICATIONS,
    PERMISSIONS.OPERATE_POS,
    PERMISSIONS.APPLY_DISCOUNT,
    PERMISSIONS.PROCESS_REFUND,
    PERMISSIONS.VIEW_SALES_REPORTS,
    PERMISSIONS.MANAGE_INVENTORY,
    PERMISSIONS.VIEW_RECIPES,
    PERMISSIONS.MANAGE_RECIPES,
    PERMISSIONS.MANAGE_SUPPLIERS,
    PERMISSIONS.MANAGE_EMPLOYEES,
    PERMISSIONS.SELF_ATTENDANCE,
    PERMISSIONS.MANAGE_RESERVATIONS,
    PERMISSIONS.VIEW_ANALYTICS,
  ],
  [ROLES.WAITER]: [
    PERMISSIONS.VIEW_OVERVIEW,
    PERMISSIONS.VIEW_RESTAURANT,
    PERMISSIONS.MANAGE_TABLES,
    PERMISSIONS.VERIFY_ORDERS,
    PERMISSIONS.VIEW_STAFF_ORDERS,
    PERMISSIONS.VIEW_NOTIFICATIONS,
    PERMISSIONS.SELF_ATTENDANCE,
    PERMISSIONS.MANAGE_RESERVATIONS,
  ],
  [ROLES.CASHIER]: [
    PERMISSIONS.VIEW_OVERVIEW,
    PERMISSIONS.VIEW_RESTAURANT,
    PERMISSIONS.VIEW_STAFF_ORDERS,
    PERMISSIONS.VIEW_NOTIFICATIONS,
    PERMISSIONS.OPERATE_POS,
  ],
  [ROLES.KITCHEN_STAFF]: [
    PERMISSIONS.VIEW_OVERVIEW,
    PERMISSIONS.VIEW_RESTAURANT,
    PERMISSIONS.OPERATE_KDS,
    PERMISSIONS.VIEW_RECIPES,
    PERMISSIONS.SELF_ATTENDANCE,
    PERMISSIONS.VIEW_NOTIFICATIONS,
  ],
  [ROLES.INVENTORY_MANAGER]: [
    PERMISSIONS.VIEW_OVERVIEW,
    PERMISSIONS.VIEW_RESTAURANT,
    PERMISSIONS.MANAGE_INVENTORY,
    PERMISSIONS.VIEW_RECIPES,
    PERMISSIONS.MANAGE_RECIPES,
    PERMISSIONS.MANAGE_SUPPLIERS,
    PERMISSIONS.SELF_ATTENDANCE,
    PERMISSIONS.VIEW_NOTIFICATIONS,
  ],
});

/**
 * Returns the list of roles an actor is permitted to create or assign.
 * Super Admin cannot be assigned by anyone other than an existing Super Admin.
 */
export function getAssignableRoles(actorRole) {
  if (actorRole === ROLES.SUPER_ADMIN) {
    return ALL_ROLES.filter((role) => role !== ROLES.SUPER_ADMIN);
  }
  if (actorRole === ROLES.RESTAURANT_OWNER) {
    return [
      ROLES.MANAGER,
      ROLES.WAITER,
      ROLES.CASHIER,
      ROLES.KITCHEN_STAFF,
      ROLES.INVENTORY_MANAGER,
    ];
  }
  if (actorRole === ROLES.MANAGER) {
    return [
      ROLES.WAITER,
      ROLES.CASHIER,
      ROLES.KITCHEN_STAFF,
      ROLES.INVENTORY_MANAGER,
    ];
  }
  return [];
}

export function hasPermission(role, permission) {
  const perms = ROLE_PERMISSIONS[role] || [];
  return perms.includes(permission);
}
