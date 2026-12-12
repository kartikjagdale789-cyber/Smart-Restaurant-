import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Armchair,
  BarChart3,
  BellRing,
  BookOpen,
  Boxes,
  Building2,
  CalendarCheck,
  CalendarClock,
  ChefHat,
  Clock,
  CreditCard,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Percent,
  Power,
  Settings,
  Shield,
  Truck,
  UserCog,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { NotificationCenter } from '../components/common/NotificationCenter';
import { Badge } from '../components/ui/Badge';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { getStoredToken } from '../services/api';
import { createStaffSocket } from '../services/socketClient';
import { getInitials } from '../utils/formatters';
import {
  PERMISSIONS,
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
  hasUserPermission,
} from '../utils/roles';

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [socket, setSocket] = useState(null);
  const { user, restaurant, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    const s = createStaffSocket(token);
    setSocket(s);
    return () => s.disconnect();
  }, []);

  const navItems = [
    {
      label: 'Overview',
      to: '/admin/overview',
      icon: LayoutDashboard,
      visible: hasUserPermission(user, PERMISSIONS.VIEW_OVERVIEW),
    },
    {
      label: 'Menu Overview',
      to: '/admin/menu-overview',
      icon: UtensilsCrossed,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_MENU),
    },
    {
      label: 'Categories',
      to: '/admin/categories',
      icon: FolderTree,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_MENU),
    },
    {
      label: 'Food Items',
      to: '/admin/menu',
      icon: UtensilsCrossed,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_MENU),
    },
    {
      label: 'Deals & Offers',
      to: '/admin/offers',
      icon: Percent,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_MENU),
    },
    {
      label: 'Availability Management',
      to: '/admin/availability',
      icon: Power,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_MENU),
    },
    {
      label: 'Tables & QR Codes',
      to: '/admin/tables',
      icon: Armchair,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_TABLES),
    },
    {
      label: 'Kitchen Stations',
      to: '/admin/kitchen-stations',
      icon: ChefHat,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_STATIONS),
    },
    {
      label: 'Inventory',
      to: '/admin/inventory',
      icon: Boxes,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_INVENTORY),
    },
    {
      label: 'Recipes',
      to: '/admin/recipes',
      icon: BookOpen,
      visible: hasUserPermission(user, PERMISSIONS.VIEW_RECIPES),
    },
    {
      label: 'Suppliers',
      to: '/admin/suppliers',
      icon: Truck,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_SUPPLIERS),
    },
    {
      label: 'Employees',
      to: '/admin/employees',
      icon: UserCog,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_EMPLOYEES),
    },
    {
      label: 'Attendance',
      to: '/admin/attendance',
      icon: Clock,
      visible: hasUserPermission(user, PERMISSIONS.SELF_ATTENDANCE),
    },
    {
      label: 'Shifts',
      to: '/admin/shifts',
      icon: CalendarClock,
      visible: hasUserPermission(user, PERMISSIONS.SELF_ATTENDANCE),
    },
    {
      label: 'Reservations',
      to: '/admin/reservations',
      icon: CalendarCheck,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_RESERVATIONS),
    },
    {
      label: 'Restaurant Profile',
      to: '/admin/restaurant',
      icon: Building2,
      visible: hasUserPermission(user, PERMISSIONS.VIEW_RESTAURANT),
    },
    {
      label: 'User Management',
      to: '/admin/users',
      icon: Users,
      visible: hasUserPermission(user, PERMISSIONS.VIEW_USERS),
    },
    {
      label: 'Roles & Permissions',
      to: '/admin/roles',
      icon: Shield,
      visible: hasUserPermission(user, PERMISSIONS.VIEW_ROLES),
    },
    {
      label: 'Settings',
      to: '/admin/settings',
      icon: Settings,
      visible:
        hasUserPermission(user, PERMISSIONS.MANAGE_SETTINGS) ||
        hasUserPermission(user, PERMISSIONS.VIEW_RESTAURANT),
    },
  ].filter((item) => item.visible);

  const handleLogout = async () => {
    await logout();
    toast.info('You have been logged out securely.', 'Signed Out');
    navigate('/login', { replace: true });
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-300">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <UtensilsCrossed className="h-4.5 w-4.5" />
          </div>
          <div>
            <span className="font-display text-base font-bold tracking-tight text-white">
              RestaurantOS
            </span>
            <p className="text-[11px] font-medium text-slate-400">Operations Suite</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Active Restaurant Pill */}
      <div className="border-b border-slate-800/80 px-4 py-3.5">
        <div className="rounded-xl bg-slate-800/70 px-3.5 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Active Workspace
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-white">
            {restaurant ? restaurant.name : 'Setup Required'}
          </p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        {(hasUserPermission(user, PERMISSIONS.VIEW_STAFF_ORDERS) ||
          hasUserPermission(user, PERMISSIONS.OPERATE_KDS) ||
          hasUserPermission(user, PERMISSIONS.OPERATE_POS)) && (
          <div className="mt-4 border-t border-slate-800 pt-4 space-y-1">
            {hasUserPermission(user, PERMISSIONS.VIEW_STAFF_ORDERS) && (
              <Link
                to="/staff/overview"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-emerald-300 hover:bg-slate-800"
              >
                <BellRing className="h-4.5 w-4.5 shrink-0" />
                <span>Staff Dashboard</span>
              </Link>
            )}
            {hasUserPermission(user, PERMISSIONS.OPERATE_KDS) && (
              <Link
                to="/kds"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-amber-300 hover:bg-slate-800"
              >
                <ChefHat className="h-4.5 w-4.5 shrink-0" />
                <span>Kitchen Display (KDS)</span>
              </Link>
            )}
            {hasUserPermission(user, PERMISSIONS.OPERATE_POS) && (
              <Link
                to="/pos/terminal"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-sky-300 hover:bg-slate-800"
              >
                <CreditCard className="h-4.5 w-4.5 shrink-0" />
                <span>POS &amp; Billing</span>
              </Link>
            )}
            {hasUserPermission(user, PERMISSIONS.VIEW_SALES_REPORTS) && (
              <Link
                to="/pos/reports"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-indigo-300 hover:bg-slate-800"
              >
                <BarChart3 className="h-4.5 w-4.5 shrink-0" />
                <span>Sales Reports</span>
              </Link>
            )}
          </div>
        )}
      </nav>

      {/* Sidebar Footer Logout */}
      <div className="border-t border-slate-800 p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-rose-500/10 hover:text-rose-400"
        >
          <LogOut className="h-4.5 w-4.5 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 w-64">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 sm:flex">
              <Badge variant="indigo">Phase 4</Badge>
              <span className="text-xs font-medium text-slate-500">
                POS, Billing, Payments &amp; Reports
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {hasUserPermission(user, PERMISSIONS.VIEW_NOTIFICATIONS) && (
              <NotificationCenter socket={socket} />
            )}
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-900">{user?.fullName}</p>
              <div className="flex items-center justify-end gap-1.5">
                <Badge variant={ROLE_BADGE_VARIANTS[user?.role] || 'slate'}>
                  {ROLE_LABELS[user?.role] || user?.role}
                </Badge>
              </div>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white shadow-sm">
              {getInitials(user?.fullName)}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
