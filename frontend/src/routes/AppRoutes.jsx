import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from '../layouts/AdminLayout';
import { PosLayout } from '../layouts/PosLayout';
import { StaffLayout } from '../layouts/StaffLayout';
import { AvailabilityPage } from '../pages/admin/AvailabilityPage';
import { AttendancePage } from '../pages/admin/AttendancePage';
import { CategoriesPage } from '../pages/admin/CategoriesPage';
import { EmployeesPage } from '../pages/admin/EmployeesPage';
import { FoodItemsPage } from '../pages/admin/FoodItemsPage';
import { InventoryPage } from '../pages/admin/InventoryPage';
import { KitchenStationsPage } from '../pages/admin/KitchenStationsPage';
import { MenuOverviewPage } from '../pages/admin/MenuOverviewPage';
import { OffersPage } from '../pages/admin/OffersPage';
import { OverviewPage } from '../pages/admin/OverviewPage';
import { RecipesPage } from '../pages/admin/RecipesPage';
import { ReservationsPage } from '../pages/admin/ReservationsPage';
import { RestaurantProfilePage } from '../pages/admin/RestaurantProfilePage';
import { RolesPermissionsPage } from '../pages/admin/RolesPermissionsPage';
import { SettingsPage } from '../pages/admin/SettingsPage';
import { ShiftsPage } from '../pages/admin/ShiftsPage';
import { SuppliersPage } from '../pages/admin/SuppliersPage';
import { TablesPage } from '../pages/admin/TablesPage';
import { UsersPage } from '../pages/admin/UsersPage';
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage';
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { CustomerMenuPage } from '../pages/customer/CustomerMenuPage';
import { CustomerOrderTrackingPage } from '../pages/customer/CustomerOrderTrackingPage';
import { KdsDisplayPage } from '../pages/kds/KdsDisplayPage';
import { InvoicesPage } from '../pages/pos/InvoicesPage';
import { PosPage } from '../pages/pos/PosPage';
import { SalesDashboardPage } from '../pages/pos/SalesDashboardPage';
import { TransactionsPage } from '../pages/pos/TransactionsPage';
import { StaffDashboardPage } from '../pages/staff/StaffDashboardPage';
import { PERMISSIONS } from '../utils/roles';
import { ProtectedRoute, PublicOnlyRoute } from './ProtectedRoute';

export function AppRoutes() {
  return (
    <Routes>
      {/* Public Customer QR Ordering & Real-Time Tracking (Mobile-First UI) */}
      <Route
        path="/menu/:restaurantSlug/table/:qrToken"
        element={<CustomerMenuPage />}
      />
      <Route
        path="/menu/:restaurantSlug/table/:qrToken/order/:orderId"
        element={<CustomerOrderTrackingPage />}
      />

      {/* Public Auth Routes */}
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      {/* Dedicated Full-Screen Kitchen Display System (KDS) */}
      <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.OPERATE_KDS} />}>
        <Route path="/kds" element={<KdsDisplayPage />} />
      </Route>

      {/* Dedicated POS, Billing & Sales Reports */}
      <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.OPERATE_POS} />}>
        <Route path="/pos" element={<PosLayout />}>
          <Route index element={<Navigate to="/pos/terminal" replace />} />
          <Route path="terminal" element={<PosPage />} />
          <Route path="invoices" element={<InvoicesPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.VIEW_SALES_REPORTS} />}>
            <Route path="reports" element={<SalesDashboardPage />} />
          </Route>
        </Route>
      </Route>

      {/* Dedicated Staff & Waiter Dashboard */}
      <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.VIEW_STAFF_ORDERS} />}>
        <Route path="/staff" element={<StaffLayout />}>
          <Route index element={<Navigate to="/staff/overview" replace />} />
          <Route path="overview" element={<StaffDashboardPage filterMode="overview" />} />
          <Route path="new-orders" element={<StaffDashboardPage filterMode="new" />} />
          <Route path="active" element={<StaffDashboardPage filterMode="active" />} />
          <Route path="preparing" element={<StaffDashboardPage filterMode="preparing" />} />
          <Route path="ready" element={<StaffDashboardPage filterMode="ready" />} />
          <Route path="served" element={<StaffDashboardPage filterMode="served" />} />
          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_TABLES} />}>
            <Route path="tables" element={<TablesPage />} />
          </Route>
          <Route path="history" element={<StaffDashboardPage filterMode="history" />} />
        </Route>
      </Route>

      {/* Protected Admin Dashboard Routes */}
      <Route element={<ProtectedRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/overview" replace />} />
          <Route path="overview" element={<OverviewPage />} />

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_MENU} />}>
            <Route path="menu-overview" element={<MenuOverviewPage />} />
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="menu" element={<FoodItemsPage />} />
            <Route path="offers" element={<OffersPage />} />
            <Route path="availability" element={<AvailabilityPage />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_TABLES} />}>
            <Route path="tables" element={<TablesPage />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_STATIONS} />}>
            <Route path="kitchen-stations" element={<KitchenStationsPage />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_INVENTORY} />}>
            <Route path="inventory" element={<InventoryPage />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.VIEW_RECIPES} />}>
            <Route path="recipes" element={<RecipesPage />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_SUPPLIERS} />}>
            <Route path="suppliers" element={<SuppliersPage />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_EMPLOYEES} />}>
            <Route path="employees" element={<EmployeesPage />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.SELF_ATTENDANCE} />}>
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="shifts" element={<ShiftsPage />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.MANAGE_RESERVATIONS} />}>
            <Route path="reservations" element={<ReservationsPage />} />
          </Route>

          <Route path="restaurant" element={<RestaurantProfilePage />} />

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.VIEW_USERS} />}>
            <Route path="users" element={<UsersPage />} />
          </Route>

          <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.VIEW_ROLES} />}>
            <Route path="roles" element={<RolesPermissionsPage />} />
          </Route>

          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>

      {/* Fallback Redirects */}
      <Route path="/" element={<Navigate to="/admin/overview" replace />} />
      <Route path="*" element={<Navigate to="/admin/overview" replace />} />
    </Routes>
  );
}
