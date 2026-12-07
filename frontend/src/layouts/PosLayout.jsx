import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BellRing,
  CreditCard,
  FileText,
  LogOut,
  Menu,
  Receipt,
  Settings,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { getInitials } from '../utils/formatters';
import { PERMISSIONS, ROLE_LABELS, hasUserPermission } from '../utils/roles';

export function PosLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, restaurant, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const navItems = [
    {
      label: 'POS Terminal',
      to: '/pos/terminal',
      icon: CreditCard,
      visible: hasUserPermission(user, PERMISSIONS.OPERATE_POS),
    },
    {
      label: 'Invoices & Billing',
      to: '/pos/invoices',
      icon: FileText,
      visible: hasUserPermission(user, PERMISSIONS.OPERATE_POS),
    },
    {
      label: 'Payments & Refunds',
      to: '/pos/transactions',
      icon: Receipt,
      visible: hasUserPermission(user, PERMISSIONS.OPERATE_POS),
    },
    {
      label: 'Sales Reports',
      to: '/pos/reports',
      icon: BarChart3,
      visible: hasUserPermission(user, PERMISSIONS.VIEW_SALES_REPORTS),
    },
  ].filter((item) => item.visible);

  const handleLogout = async () => {
    await logout();
    toast.info('Logged out from POS.', 'Signed Out');
    navigate('/login', { replace: true });
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-300">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <UtensilsCrossed className="h-4.5 w-4.5" />
          </div>
          <div>
            <span className="font-display text-base font-bold text-white">POS &amp; Billing</span>
            <p className="text-[11px] text-slate-400">
              {restaurant?.name || 'RestaurantOS'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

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

        <div className="mt-4 border-t border-slate-800 pt-4 space-y-1">
          {hasUserPermission(user, PERMISSIONS.VIEW_STAFF_ORDERS) && (
            <Link
              to="/staff/overview"
              className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-emerald-300 hover:bg-slate-800"
            >
              <BellRing className="h-4.5 w-4.5 shrink-0" />
              <span>Staff Dashboard</span>
            </Link>
          )}
          <Link
            to="/admin/overview"
            className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
          >
            <Settings className="h-4.5 w-4.5 shrink-0" />
            <span>Admin Workspace</span>
          </Link>
        </div>
      </nav>

      <div className="border-t border-slate-800 p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 hover:bg-rose-500/10 hover:text-rose-400"
        >
          <LogOut className="h-4.5 w-4.5 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="fixed inset-y-0 left-0 w-64">
          <SidebarContent />
        </div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Badge variant="indigo">Phase 4 · POS &amp; Billing</Badge>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-900">{user?.fullName}</p>
              <p className="text-xs text-slate-500">
                {ROLE_LABELS[user?.role] || user?.role}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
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
