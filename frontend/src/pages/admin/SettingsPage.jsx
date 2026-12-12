import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ShieldCheck } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { restaurantService } from '../../services/restaurantService';
import { extractApiError, formatDateTime } from '../../utils/formatters';
import { PERMISSIONS, ROLE_LABELS, hasUserPermission } from '../../utils/roles';

const TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+05:30)' },
  { value: 'UTC', label: 'UTC' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UTC+04:00)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT, UTC+08:00)' },
];

export function SettingsPage() {
  const { user, setRestaurant } = useAuth();
  const toast = useToast();
  const canEditSettings = hasUserPermission(user, PERMISSIONS.MANAGE_SETTINGS);

  const [restaurant, setLocalRestaurant] = useState(null);
  const [settings, setSettings] = useState({
    timezone: 'Asia/Kolkata',
    taxEnabled: true,
    defaultTaxRate: 5,
    cgstRate: 2.5,
    sgstRate: 2.5,
    serviceChargeEnabled: false,
    serviceChargeRate: 0,
    roundingMode: 'two_decimals',
    invoicePrefix: 'INV',
    orderNotifications: true,
    lowStockAlerts: true,
    insufficientStockPolicy: 'block',
    reservationSlotMinutes: 90,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const rest = await restaurantService.getMyRestaurant();
        if (!active) return;
        setLocalRestaurant(rest);
        if (rest?.settings) {
          setSettings({
            timezone: rest.settings.timezone || 'Asia/Kolkata',
            taxEnabled: Boolean(rest.settings.taxEnabled),
            defaultTaxRate: rest.settings.defaultTaxRate ?? 5,
            cgstRate: rest.settings.cgstRate ?? 2.5,
            sgstRate: rest.settings.sgstRate ?? 2.5,
            serviceChargeEnabled: Boolean(rest.settings.serviceChargeEnabled),
            serviceChargeRate: rest.settings.serviceChargeRate ?? 0,
            roundingMode: rest.settings.roundingMode || 'two_decimals',
            invoicePrefix: rest.settings.invoicePrefix || 'INV',
            orderNotifications: Boolean(rest.settings.orderNotifications),
            lowStockAlerts: Boolean(rest.settings.lowStockAlerts),
            insufficientStockPolicy: rest.settings.insufficientStockPolicy || 'block',
            reservationSlotMinutes: rest.settings.reservationSlotMinutes ?? 90,
          });
        }
      } catch (err) {
        if (active) toast.error(extractApiError(err, 'Failed to load settings.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [toast]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!restaurant || !canEditSettings) return;

    setSaving(true);
    try {
      const cgst = Number(settings.cgstRate) || 0;
      const sgst = Number(settings.sgstRate) || 0;
      const updated = await restaurantService.updateRestaurant(restaurant._id, {
        settings: {
          timezone: settings.timezone,
          taxEnabled: settings.taxEnabled,
          cgstRate: cgst,
          sgstRate: sgst,
          defaultTaxRate: cgst + sgst,
          serviceChargeEnabled: settings.serviceChargeEnabled,
          serviceChargeRate: Number(settings.serviceChargeRate) || 0,
          roundingMode: settings.roundingMode,
          invoicePrefix: settings.invoicePrefix.trim().toUpperCase() || 'INV',
          orderNotifications: settings.orderNotifications,
          lowStockAlerts: settings.lowStockAlerts,
          insufficientStockPolicy: settings.insufficientStockPolicy,
          reservationSlotMinutes: Number(settings.reservationSlotMinutes) || 90,
        },
      });
      setLocalRestaurant(updated);
      setRestaurant(updated);
      toast.success('Operational settings saved.', 'Settings Updated');
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to update settings.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <PageLoader label="Loading settings..." />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure tax defaults, timezone, alerts, and review your security session.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Restaurant Preferences"
            description="Persisted to your restaurant profile and reused by Billing & Inventory in later phases."
          />
          <CardBody>
            {!restaurant ? (
              <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <Building2 className="h-5 w-5 text-indigo-600" />
                  <p className="text-sm text-slate-700">
                    Create your restaurant profile first to configure operational preferences.
                  </p>
                </div>
                <Link to="/admin/restaurant">
                  <Button size="sm">Setup Restaurant</Button>
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSave} className="space-y-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Select
                    label="Timezone"
                    name="timezone"
                    value={settings.timezone}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, timezone: e.target.value }))
                    }
                    options={TIMEZONES}
                    disabled={!canEditSettings}
                  />

                  <Input
                    label="Invoice Number Prefix"
                    name="invoicePrefix"
                    maxLength={10}
                    value={settings.invoicePrefix}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, invoicePrefix: e.target.value }))
                    }
                    disabled={!canEditSettings}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Input
                    label="CGST Rate (%)"
                    name="cgstRate"
                    type="number"
                    min="0"
                    max="25"
                    step="0.5"
                    value={settings.cgstRate}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, cgstRate: e.target.value }))
                    }
                    disabled={!canEditSettings || !settings.taxEnabled}
                  />
                  <Input
                    label="SGST Rate (%)"
                    name="sgstRate"
                    type="number"
                    min="0"
                    max="25"
                    step="0.5"
                    value={settings.sgstRate}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, sgstRate: e.target.value }))
                    }
                    disabled={!canEditSettings || !settings.taxEnabled}
                  />
                  <Select
                    label="Bill Rounding"
                    name="roundingMode"
                    value={settings.roundingMode}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, roundingMode: e.target.value }))
                    }
                    options={[
                      { value: 'two_decimals', label: 'Exact (2 Decimals)' },
                      { value: 'nearest_integer', label: 'Round to Nearest Whole' },
                    ]}
                    disabled={!canEditSettings}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-3.5">
                    <div>
                      <p className="text-sm font-medium text-slate-900">Service Charge</p>
                      <p className="text-xs text-slate-500">
                        Apply configurable service charge to POS bills.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.serviceChargeEnabled}
                      disabled={!canEditSettings}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          serviceChargeEnabled: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>
                  <Input
                    label="Service Charge Rate (%)"
                    name="serviceChargeRate"
                    type="number"
                    min="0"
                    max="30"
                    step="0.5"
                    value={settings.serviceChargeRate}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, serviceChargeRate: e.target.value }))
                    }
                    disabled={!canEditSettings || !settings.serviceChargeEnabled}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Select
                    label="Insufficient Stock Rule (Order Confirmation)"
                    name="insufficientStockPolicy"
                    value={settings.insufficientStockPolicy}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        insufficientStockPolicy: e.target.value,
                      }))
                    }
                    options={[
                      { value: 'block', label: 'Block Order Confirmation & Notify Staff' },
                      {
                        value: 'allow_shortage',
                        label: 'Allow Confirmation, Deduct to Zero & Alert',
                      },
                    ]}
                    disabled={!canEditSettings}
                  />
                  <Input
                    label="Default Reservation Slot (mins)"
                    name="reservationSlotMinutes"
                    type="number"
                    min="30"
                    max="360"
                    value={settings.reservationSlotMinutes}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        reservationSlotMinutes: e.target.value,
                      }))
                    }
                    disabled={!canEditSettings}
                  />
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-3.5">
                    <div>
                      <p className="text-sm font-medium text-slate-900">Enable Tax / GST</p>
                      <p className="text-xs text-slate-500">
                        Apply default tax configuration to generated POS bills.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.taxEnabled}
                      disabled={!canEditSettings}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, taxEnabled: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-3.5">
                    <div>
                      <p className="text-sm font-medium text-slate-900">Order Sound &amp; Alerts</p>
                      <p className="text-xs text-slate-500">
                        Enable real-time incoming order alerts for staff &amp; KDS (Phase 3).
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.orderNotifications}
                      disabled={!canEditSettings}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, orderNotifications: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-3.5">
                    <div>
                      <p className="text-sm font-medium text-slate-900">Low Stock Alerts</p>
                      <p className="text-xs text-slate-500">
                        Notify inventory managers when ingredients drop below threshold (Phase 5).
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.lowStockAlerts}
                      disabled={!canEditSettings}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, lowStockAlerts: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>
                </div>

                {canEditSettings && (
                  <div className="flex justify-end border-t border-slate-100 pt-4">
                    <Button type="submit" loading={saving}>
                      Save Preferences
                    </Button>
                  </div>
                )}
              </form>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Account &amp; Session" />
          <CardBody className="space-y-4 text-sm">
            <div className="flex items-center gap-3 rounded-xl bg-emerald-50/70 p-3.5 text-emerald-900">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold">JWT Session Active</p>
                <p className="text-xs text-emerald-700">
                  Logging out revokes your active token on the server.
                </p>
              </div>
            </div>

            <dl className="space-y-2.5 pt-1">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Signed In As</dt>
                <dd className="font-medium text-slate-900">{user?.fullName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Email</dt>
                <dd className="truncate text-slate-700">{user?.email}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Role</dt>
                <dd>
                  <Badge variant="indigo">{ROLE_LABELS[user?.role] || user?.role}</Badge>
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Last Login</dt>
                <dd className="text-slate-700">{formatDateTime(user?.lastLoginAt)}</dd>
              </div>
            </dl>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
