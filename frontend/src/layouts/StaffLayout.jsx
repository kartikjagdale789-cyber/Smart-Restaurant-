import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Armchair,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Flame,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UtensilsCrossed,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { NotificationCenter } from '../components/common/NotificationCenter';
import { Badge } from '../components/ui/Badge';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { getStoredToken } from '../services/api';
import {
  createStaffSocket,
  playAlertChime,
  sendBrowserNotification,
} from '../services/socketClient';
import { getInitials } from '../utils/formatters';
import { PERMISSIONS, ROLE_LABELS, hasUserPermission } from '../utils/roles';

export function StaffLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  const { user, restaurant, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;

    const s = createStaffSocket(token);
    setSocket(s);

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    const onNewOrder = ({ order }) => {
      playAlertChime('info');
      toast.info(
        `New QR order ${order.orderNumber} from Table ${order.tableNumber}`,
        'New Order Received'
      );
      sendBrowserNotification(
        `New Order ${order.orderNumber}`,
        `Table ${order.tableNumber} placed an order awaiting verification.`
      );
    };

    const onOrderReady = ({ order }) => {
      playAlertChime('urgent');
      toast.success(
        `Order ${order.orderNumber} (Table ${order.tableNumber}) is READY to serve!`,
        'Order Ready'
      );
      sendBrowserNotification(
        `Order ${order.orderNumber} Ready`,
        `Table ${order.tableNumber} is ready for service.`
      );
    };

    const onOrderDelayed = ({ ticket }) => {
      playAlertChime('urgent');
      toast.error(
        `Ticket ${ticket.orderNumber} (${ticket.stationName}) is delayed!`,
        'Kitchen Delay Alert'
      );
    };

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('staff:new-order', onNewOrder);
    s.on('staff:order-ready', onOrderReady);
    s.on('staff:order-delayed', onOrderDelayed);

    return () => {
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('staff:new-order', onNewOrder);
      s.off('staff:order-ready', onOrderReady);
      s.off('staff:order-delayed', onOrderDelayed);
      s.disconnect();
    };
  }, [toast]);

  const navItems = [
    { label: 'Overview', to: '/staff/overview', icon: LayoutDashboard },
    { label: 'New Orders', to: '/staff/new-orders', icon: BellRing },
    { label: 'Active Orders', to: '/staff/active', icon: Clock },
    { label: 'Preparing Orders', to: '/staff/preparing', icon: Flame },
    { label: 'Ready Orders', to: '/staff/ready', icon: CheckCircle2 },
    { label: 'Served Orders', to: '/staff/served', icon: UtensilsCrossed },
    {
      label: 'Tables',
      to: '/staff/tables',
      icon: Armchair,
      visible: hasUserPermission(user, PERMISSIONS.MANAGE_TABLES),
    },
    { label: 'Order History', to: '/staff/history', icon: History },
  ].filter((item) => item.visible !== false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-slate-900 text-slate-300">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <UtensilsCrossed className="h-4.5 w-4.5" />
          </div>
          <div>
            <span className="font-display text-base font-bold text-white">Staff Desk</span>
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
                    ? 'bg-emerald-600 text-white shadow-sm'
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
          {hasUserPermission(user, PERMISSIONS.OPERATE_KDS) && (
            <Link
              to="/kds"
              className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-amber-300 hover:bg-slate-800"
            >
              <ChefHat className="h-4.5 w-4.5 shrink-0" />
              <span>Open Kitchen Display</span>
            </Link>
          )}
          {hasUserPermission(user, PERMISSIONS.OPERATE_POS) && (
            <Link
              to="/pos/terminal"
              className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-sky-300 hover:bg-slate-800"
            >
              <CreditCard className="h-4.5 w-4.5 shrink-0" />
              <span>POS &amp; Billing</span>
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
            <Badge variant={connected ? 'emerald' : 'amber'}>
              {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {connected ? 'Live Sync Active' : 'Reconnecting...'}
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            <NotificationCenter socket={socket} />
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-900">{user?.fullName}</p>
              <p className="text-xs text-slate-500">
                {ROLE_LABELS[user?.role] || user?.role}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
              {getInitials(user?.fullName)}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet context={{ socket, connected }} />
        </main>
      </div>
    </div>
  );
}
