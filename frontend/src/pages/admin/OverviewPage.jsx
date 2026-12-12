import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Boxes,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  PackageX,
  Receipt,
  ShieldCheck,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageLoader } from '../../components/ui/Spinner';
import { StatCard } from '../../components/ui/StatCard';
import { useAuth } from '../../hooks/useAuth';
import { inventoryService } from '../../services/inventoryService';
import { restaurantService } from '../../services/restaurantService';
import { userService } from '../../services/userService';
import {
  extractApiError,
  formatCurrency,
  formatDate,
  formatDateTime,
} from '../../utils/formatters';
import {
  PERMISSIONS,
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
  hasUserPermission,
} from '../../utils/roles';

export function OverviewPage() {
  const { user, restaurant: authRestaurant, setRestaurant } = useAuth();
  const canViewUsers = hasUserPermission(user, PERMISSIONS.VIEW_USERS);
  const canInventory = hasUserPermission(user, PERMISSIONS.MANAGE_INVENTORY);
  const canSuppliers = hasUserPermission(user, PERMISSIONS.MANAGE_SUPPLIERS);
  const canEmployees = hasUserPermission(user, PERMISSIONS.MANAGE_EMPLOYEES);
  const canReservations = hasUserPermission(user, PERMISSIONS.MANAGE_RESERVATIONS);

  const [restaurant, setLocalRestaurant] = useState(authRestaurant);
  const [userSummary, setUserSummary] = useState(null);
  const [recentUsers, setRecentUsers] = useState([]);
  const [mgmtOverview, setMgmtOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function loadOverview() {
      setLoading(true);
      setError('');
      try {
        const myRest = await restaurantService.getMyRestaurant();
        if (!isMounted) return;
        setLocalRestaurant(myRest);
        setRestaurant(myRest);

        const [usersData, overviewData] = await Promise.all([
          canViewUsers ? userService.listUsers({ limit: 5, page: 1 }) : Promise.resolve(null),
          myRest
            ? inventoryService.getManagementOverview().catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!isMounted) return;
        if (usersData) {
          setUserSummary(usersData.summary);
          setRecentUsers(usersData.users);
        }
        if (overviewData) {
          setMgmtOverview(overviewData);
        }
      } catch (err) {
        if (isMounted) {
          setError(extractApiError(err, 'Failed to load dashboard overview.'));
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadOverview();
    return () => {
      isMounted = false;
    };
  }, [canViewUsers, setRestaurant]);

  if (loading) {
    return <PageLoader label="Loading dashboard overview..." />;
  }

  const statusBadgeVariant =
    restaurant?.status === 'active'
      ? 'emerald'
      : restaurant?.status === 'suspended'
      ? 'rose'
      : 'amber';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Dashboard Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Welcome back, {user?.fullName}. Here is the live status of your RestaurantOS workspace.
          </p>
        </div>
        {canViewUsers && (
          <Link to="/admin/users">
            <Button>
              Manage Staff
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Onboarding Banner if Restaurant is not created yet */}
      {!restaurant && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Complete Your Restaurant Setup
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                Create your restaurant profile before adding staff members or configuring tax &amp;
                operational settings.
              </p>
            </div>
          </div>
          <Link to="/admin/restaurant">
            <Button>Setup Restaurant Profile</Button>
          </Link>
        </div>
      )}

      {/* Required Phase 1 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Employees"
          value={canViewUsers ? userSummary?.totalEmployees ?? 0 : 'Restricted'}
          subtitle={
            canViewUsers ? 'Staff accounts in your restaurant' : 'Requires staff view permission'
          }
          icon={Users}
          accent="indigo"
        />

        <StatCard
          title="Active Employees"
          value={canViewUsers ? userSummary?.activeEmployees ?? 0 : 'Restricted'}
          subtitle={
            canViewUsers
              ? `${userSummary?.inactiveEmployees ?? 0} inactive account(s)`
              : 'Requires staff view permission'
          }
          icon={UserCheck}
          accent="emerald"
        />

        <StatCard
          title="Restaurant Status"
          value={
            restaurant
              ? restaurant.status.charAt(0).toUpperCase() + restaurant.status.slice(1)
              : 'Not Created'
          }
          subtitle={restaurant ? `${restaurant.city}, ${restaurant.country}` : 'Setup pending'}
          icon={Building2}
          accent={restaurant?.status === 'active' ? 'emerald' : 'amber'}
          badge={
            restaurant ? (
              <Badge variant={statusBadgeVariant}>{restaurant.currency}</Badge>
            ) : (
              <Badge variant="amber">Pending</Badge>
            )
          }
        />

        <StatCard
          title="Total Registered Users"
          value={canViewUsers ? userSummary?.totalRegisteredUsers ?? 0 : 1}
          subtitle={
            canViewUsers ? 'Live count across scoped workspace' : 'Your authenticated account'
          }
          icon={ShieldCheck}
          accent="slate"
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Team Members / Account Scope */}
        <Card className="lg:col-span-2">
          <CardHeader
            title={canViewUsers ? 'Registered Team Members' : 'Your Account & Access Scope'}
            description={
              canViewUsers
                ? 'Live directory snapshot scoped strictly to your restaurant.'
                : 'Your role permissions and assigned restaurant workspace.'
            }
            action={
              canViewUsers && (
                <Link to="/admin/users">
                  <Button variant="secondary" size="sm">
                    View All
                  </Button>
                </Link>
              )
            }
          />
          <CardBody>
            {canViewUsers ? (
              recentUsers.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No team members yet"
                  description="Add waiters, kitchen staff, cashiers, or managers to start delegating operations."
                  action={
                    <Link to="/admin/users">
                      <Button size="sm">Add First Staff Member</Button>
                    </Link>
                  }
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentUsers.map((member) => (
                    <div
                      key={member._id}
                      className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {member.fullName}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {member.email} · {member.phone}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={ROLE_BADGE_VARIANTS[member.role] || 'slate'}>
                          {ROLE_LABELS[member.role] || member.role}
                        </Badge>
                        <Badge variant={member.status === 'active' ? 'emerald' : 'rose'}>
                          {member.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Signed in as {ROLE_LABELS[user?.role] || user?.role}
                    </p>
                    <p className="text-xs text-slate-500">
                      Staff management endpoints are restricted to Owners and Managers.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 p-3.5">
                    <p className="text-xs font-medium text-slate-500">Assigned Restaurant</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {restaurant?.name || 'Not Linked'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3.5">
                    <p className="text-xs font-medium text-slate-500">Account Created</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {formatDate(user?.createdAt)}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Module Status & Phase 3–4 Placeholders */}
        <Card>
          <CardHeader
            title="Operations Modules"
            description="Active Phase 2 tools and upcoming Phase 3–4 modules."
          />
          <CardBody className="space-y-3.5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Menu &amp; Table QRs</span>
                <Badge variant="emerald">Active · Phase 2</Badge>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                Digital menu catalog, deals, table floor &amp; customer QR ordering are live.
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">Live Orders &amp; KDS</span>
                <Badge variant="emerald">Active · Phase 3</Badge>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                Staff order verification, station routing, KDS &amp; Socket.IO sync are live.
              </p>
              <div className="mt-2.5 flex gap-2">
                {hasUserPermission(user, PERMISSIONS.VIEW_STAFF_ORDERS) && (
                  <Link to="/staff/overview">
                    <Button size="sm" variant="secondary">
                      Staff Desk
                    </Button>
                  </Link>
                )}
                {hasUserPermission(user, PERMISSIONS.OPERATE_KDS) && (
                  <Link to="/kds">
                    <Button size="sm">Open KDS</Button>
                  </Link>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">POS, Billing &amp; Reports</span>
                <Badge variant="emerald">Active · Phase 4</Badge>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                POS terminal, GST invoices, Cash/UPI/Razorpay, refunds &amp; sales reports.
              </p>
              <div className="mt-2.5 flex gap-2">
                {hasUserPermission(user, PERMISSIONS.OPERATE_POS) && (
                  <Link to="/pos/terminal">
                    <Button size="sm" variant="secondary">
                      Open POS
                    </Button>
                  </Link>
                )}
                {hasUserPermission(user, PERMISSIONS.VIEW_SALES_REPORTS) && (
                  <Link to="/pos/reports">
                    <Button size="sm">Sales Reports</Button>
                  </Link>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Operations &amp; Inventory
                </span>
                <Badge variant="indigo">Active · Phase 5</Badge>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                Inventory stock, recipes, auto deduction, suppliers, shifts &amp; reservations.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {canInventory && (
                  <Link to="/admin/inventory">
                    <Button size="sm" variant="secondary">
                      Inventory
                    </Button>
                  </Link>
                )}
                {canReservations && (
                  <Link to="/admin/reservations">
                    <Button size="sm">Reservations</Button>
                  </Link>
                )}
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Phase 5 Management KPIs */}
      {(canInventory || canSuppliers || canReservations) && mgmtOverview && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {canInventory && (
            <>
              <StatCard
                title="Total Ingredients"
                value={mgmtOverview.kpis?.totalIngredients ?? 0}
                subtitle={`Stock Value ${formatCurrency(
                  mgmtOverview.kpis?.totalStockValue ?? 0,
                  restaurant?.currency || 'INR'
                )}`}
                icon={Boxes}
                accent="indigo"
              />
              <StatCard
                title="Low Stock Items"
                value={mgmtOverview.kpis?.lowStockItems ?? 0}
                subtitle="Below minimum threshold"
                icon={AlertTriangle}
                accent="amber"
              />
              <StatCard
                title="Out of Stock Items"
                value={mgmtOverview.kpis?.outOfStockItems ?? 0}
                subtitle="Needs restock"
                icon={PackageX}
                accent="rose"
              />
            </>
          )}
          {canSuppliers && (
            <StatCard
              title="Total Suppliers"
              value={mgmtOverview.kpis?.totalSuppliers ?? 0}
              subtitle="Vendor directory"
              icon={Truck}
              accent="slate"
            />
          )}
          {canReservations && (
            <StatCard
              title="Today's Reservations"
              value={mgmtOverview.kpis?.todaysReservations ?? 0}
              subtitle="Pending & confirmed today"
              icon={CalendarCheck}
              accent="emerald"
            />
          )}
        </div>
      )}

      {/* Phase 5 Recent Activity Feeds */}
      {(canInventory || canSuppliers || canReservations || canEmployees) && mgmtOverview && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {canInventory && (
            <Card>
              <CardHeader
                title="Recent Stock Movements"
                description="Latest stock-in, deductions, wastage & adjustments"
                action={
                  <Link to="/admin/inventory">
                    <Button size="sm" variant="secondary">
                      Open Inventory
                    </Button>
                  </Link>
                }
              />
              <CardBody>
                {(mgmtOverview.recentStockMovements || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No recent stock movements.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {mgmtOverview.recentStockMovements.map((mv) => (
                      <div key={mv._id} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="font-semibold text-slate-800">
                            {mv.ingredientId?.name || 'Ingredient'} · {mv.movementType}
                          </p>
                          <p className="text-slate-500">
                            {mv.reason || '—'} · {formatDateTime(mv.createdAt)}
                          </p>
                        </div>
                        <span
                          className={`font-bold ${
                            mv.quantityChange >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {mv.quantityChange >= 0 ? `+${mv.quantityChange}` : mv.quantityChange}{' '}
                          {mv.ingredientId?.unit || mv.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {canSuppliers && (
            <Card>
              <CardHeader
                title="Recent Purchases"
                description="Latest supplier purchase invoices"
                action={
                  <Link to="/admin/suppliers">
                    <Button size="sm" variant="secondary">
                      View Suppliers
                    </Button>
                  </Link>
                }
              />
              <CardBody>
                {(mgmtOverview.recentPurchases || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No recent purchases recorded.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {mgmtOverview.recentPurchases.map((pur) => (
                      <div key={pur._id} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="font-semibold text-slate-800">
                            <Receipt className="mr-1 inline h-3.5 w-3.5 text-indigo-600" />
                            {pur.purchaseNumber} · {pur.supplierId?.name || 'Supplier'}
                          </p>
                          <p className="text-slate-500">
                            {formatDate(pur.purchaseDate)} · {pur.items?.length || 0} item(s)
                          </p>
                        </div>
                        <span className="font-bold text-slate-900">
                          {formatCurrency(pur.totalAmount, restaurant?.currency || 'INR')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {canReservations && (
            <Card>
              <CardHeader
                title="Recent Reservations"
                description="Upcoming & recent table bookings"
                action={
                  <Link to="/admin/reservations">
                    <Button size="sm" variant="secondary">
                      Manage Bookings
                    </Button>
                  </Link>
                }
              />
              <CardBody>
                {(mgmtOverview.recentReservations || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No reservations found.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {mgmtOverview.recentReservations.map((res) => (
                      <div key={res._id} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="font-semibold text-slate-800">
                            {res.customerName} · Table {res.tableId?.tableNumber || res.tableNumber}
                          </p>
                          <p className="text-slate-500">
                            {res.dateKey} at {res.timeSlot} · {res.guestCount} guests
                          </p>
                        </div>
                        <Badge
                          variant={
                            res.status === 'CONFIRMED'
                              ? 'emerald'
                              : res.status === 'PENDING'
                              ? 'amber'
                              : 'slate'
                          }
                        >
                          {res.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {canEmployees && (
            <Card>
              <CardHeader
                title="Recent Employee Activity"
                description="Audit trail across staff & operations"
                action={
                  <Link to="/admin/employees">
                    <Button size="sm" variant="secondary">
                      View Employees
                    </Button>
                  </Link>
                }
              />
              <CardBody>
                {(mgmtOverview.recentEmployeeActivity || []).length === 0 ? (
                  <p className="text-xs text-slate-500">No employee activity logged yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {mgmtOverview.recentEmployeeActivity.map((log) => (
                      <div key={log._id} className="flex items-start justify-between gap-2 py-2.5">
                        <div>
                          <p className="font-semibold text-slate-800">
                            <Activity className="mr-1 inline h-3.5 w-3.5 text-emerald-600" />
                            {log.summary}
                          </p>
                          <p className="text-slate-500">{log.actorName}</p>
                        </div>
                        <span className="shrink-0 text-slate-400">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
