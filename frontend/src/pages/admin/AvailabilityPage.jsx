import { useCallback, useEffect, useState } from 'react';
import { Clock, Power, Search } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageLoader } from '../../components/ui/Spinner';
import { useToast } from '../../hooks/useToast';
import { menuService } from '../../services/menuService';
import { extractApiError } from '../../utils/formatters';

export function AvailabilityPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState('');

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await menuService.listMenuItems({
        search: search.trim() || undefined,
        limit: 100,
      });
      setItems(res.items || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load availability controls.'));
    } finally {
      setLoading(false);
    }
  }, [search, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadItems();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadItems]);

  const handleStatusChange = async (item, nextStatus) => {
    setUpdatingId(item._id);
    try {
      await menuService.updateAvailability(item._id, {
        status: nextStatus,
        isAvailable: nextStatus === 'available',
        scheduleEnabled: item.availability?.scheduleEnabled || false,
        startTime: item.availability?.startTime || '08:00',
        endTime: item.availability?.endTime || '23:00',
      });
      toast.success(`${item.name} marked as ${nextStatus}.`, 'Availability Updated');
      await loadItems();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to update dish availability.'));
    } finally {
      setUpdatingId('');
    }
  };

  const handleScheduleSave = async (item, scheduleEnabled, startTime, endTime) => {
    setUpdatingId(item._id);
    try {
      await menuService.updateAvailability(item._id, {
        status: item.availability?.status || 'available',
        isAvailable: (item.availability?.status || 'available') === 'available',
        scheduleEnabled,
        startTime,
        endTime,
      });
      toast.success(`Schedule updated for ${item.name}.`);
      await loadItems();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update schedule.'));
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Availability Management
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Instantly mark dishes Available, Sold Out (Unavailable), Disabled, or configure serving hours.
        </p>
      </div>

      <Card>
        <CardBody className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter dishes by name..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {loading ? (
            <PageLoader label="Loading availability status..." />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Power}
              title="No food items found"
              description="Add food items first to manage their real-time availability."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {items.map((item) => {
                const status = item.availability?.status || 'available';
                const scheduleEnabled = Boolean(item.availability?.scheduleEnabled);
                const startTime = item.availability?.startTime || '08:00';
                const endTime = item.availability?.endTime || '23:00';
                const busy = updatingId === item._id;

                return (
                  <div
                    key={item._id}
                    className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-sm font-semibold text-slate-900">{item.name}</h3>
                        <Badge
                          variant={
                            status === 'available'
                              ? 'emerald'
                              : status === 'unavailable'
                              ? 'amber'
                              : 'rose'
                          }
                        >
                          {status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.categoryId?.name || 'Uncategorized'} · {item.kitchenStationId}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
                        <Clock className="h-3.5 w-3.5 text-slate-500" />
                        <label className="flex items-center gap-1.5 font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={scheduleEnabled}
                            disabled={busy}
                            onChange={(e) =>
                              handleScheduleSave(item, e.target.checked, startTime, endTime)
                            }
                          />
                          Schedule
                        </label>
                        {scheduleEnabled && (
                          <>
                            <input
                              type="time"
                              value={startTime}
                              disabled={busy}
                              onChange={(e) =>
                                handleScheduleSave(item, true, e.target.value, endTime)
                              }
                              className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
                            />
                            <span>to</span>
                            <input
                              type="time"
                              value={endTime}
                              disabled={busy}
                              onChange={(e) =>
                                handleScheduleSave(item, true, startTime, e.target.value)
                              }
                              className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
                            />
                          </>
                        )}
                      </div>

                      <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
                        {['available', 'unavailable', 'disabled'].map((opt) => (
                          <Button
                            key={opt}
                            size="sm"
                            variant={status === opt ? 'primary' : 'ghost'}
                            disabled={busy}
                            onClick={() => handleStatusChange(item, opt)}
                            className="capitalize"
                          >
                            {opt}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
