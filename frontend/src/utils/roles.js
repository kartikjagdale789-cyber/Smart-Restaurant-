export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  RESTAURANT_OWNER: 'restaurant_owner',
  MANAGER: 'manager',
  WAITER: 'waiter',
  CASHIER: 'cashier',
  KITCHEN_STAFF: 'kitchen_staff',
  INVENTORY_MANAGER: 'inventory_manager',
};

export const ROLE_LABELS = {
  [ROLES.SUPER_ADMIN]: 'Super Admin',
  [ROLES.RESTAURANT_OWNER]: 'Restaurant Owner',
  [ROLES.MANAGER]: 'Manager',
  [ROLES.WAITER]: 'Waiter',
  [ROLES.CASHIER]: 'Cashier',
  [ROLES.KITCHEN_STAFF]: 'Kitchen Staff',
  [ROLES.INVENTORY_MANAGER]: 'Inventory Manager',
};

export const ROLE_BADGE_VARIANTS = {
  [ROLES.SUPER_ADMIN]: 'purple',
  [ROLES.RESTAURANT_OWNER]: 'indigo',
  [ROLES.MANAGER]: 'blue',
  [ROLES.WAITER]: 'emerald',
  [ROLES.CASHIER]: 'amber',
  [ROLES.KITCHEN_STAFF]: 'orange',
  [ROLES.INVENTORY_MANAGER]: 'slate',
};

export const PERMISSIONS = {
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
};

export const PERMISSION_LABELS = {
  view_overview: 'View Dashboard Overview',
  manage_all_restaurants: 'Manage All Platform Restaurants',
  create_restaurant: 'Create Restaurant Profile',
  view_restaurant: 'View Restaurant Profile',
  update_restaurant: 'Edit Restaurant Profile',
  manage_settings: 'Manage Restaurant Settings',
  view_users: 'View Staff Directory',
  create_users: 'Add Staff Accounts',
  update_users: 'Edit Staff & Assign Roles',
  toggle_user_status: 'Activate / Deactivate Staff',
  view_roles: 'View Roles & Permissions',
  manage_menu: 'Menu Management',
  manage_tables: 'Table & QR Management',
  verify_orders: 'Verify & Serve Customer Orders',
  view_staff_orders: 'View Staff Order Queue',
  manage_stations: 'Manage Kitchen Stations',
  operate_kds: 'Kitchen Display System (KDS)',
  manage_priority: 'Update Kitchen Order Priority',
  view_notifications: 'View Real-Time Notifications',
  operate_pos: 'POS, Billing & Payments',
  apply_discount: 'Apply POS Discounts',
  process_refund: 'Approve & Process Refunds',
  view_sales_reports: 'View Sales & Billing Reports',
  manage_inventory: 'Inventory & Stock Operations',
  view_recipes: 'View Dish Recipes',
  manage_recipes: 'Manage Dish Recipes',
  manage_suppliers: 'Suppliers & Purchases',
  manage_employees: 'Employee, Shift & Attendance Management',
  self_attendance: 'Daily Check-In / Check-Out',
  manage_reservations: 'Table Reservation Management',
  view_analytics: 'Analytics & Reports (Phase 6)',
};

export function hasUserPermission(user, permission) {
  if (!user) return false;
  if (user.role === ROLES.SUPER_ADMIN) return true;
  return Array.isArray(user.permissions) && user.permissions.includes(permission);
}

export function getAssignableRoles(actorRole) {
  if (actorRole === ROLES.SUPER_ADMIN) {
    return [
      ROLES.RESTAURANT_OWNER,
      ROLES.MANAGER,
      ROLES.WAITER,
      ROLES.CASHIER,
      ROLES.KITCHEN_STAFF,
      ROLES.INVENTORY_MANAGER,
    ];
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
