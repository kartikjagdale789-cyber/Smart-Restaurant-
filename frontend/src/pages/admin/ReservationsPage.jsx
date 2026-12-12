import { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  Edit2,
  Plus,
  Search,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { StatCard } from '../../components/ui/StatCard';
import { useToast } from '../../hooks/useToast';
import { reservationService } from '../../services/reservationService';
import { tableService } from '../../services/tableService';
import { extractApiError } from '../../utils/formatters';

const STATUS_BADGE = {
  PENDING: { label: 'PENDING', variant: 'amber' },
  CONFIRMED: { label: 'CONFIRMED', variant: 'emerald' },
  CANCELLED: { label: 'CANCELLED', variant: 'rose' },
  COMPLETED: { label: 'COMPLETED', variant: 'indigo' },
  NO_SHOW: { label: 'NO SHOW', variant: 'slate' },
};

export function ReservationsPage() {
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [reservations, setReservations] = useState([]);
  const [summary, setSummary] = useState({
    totalReservations: 0,
    todayTotal: 0,
    todayPending: 0,
    todayConfirmed: 0,
  });
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [todayKey, setTodayKey] = useState('');
  const [tables, setTables] = useState([]);
  const [availabilityTables, setAvailabilityTables] = useState([]);

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRes, setEditingRes] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    guestCount: '2',
    dateKey: new Date().toISOString().slice(0, 10),
    timeSlot: '19:30',
    durationMinutes: '90',
    tableId: '',
    specialRequests: '',
    status: 'CONFIRMED',
  });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [resData, tblData] = await Promise.all([
        reservationService.listReservations({
          search: search.trim() || undefined,
          dateKey: dateFilter || undefined,
          status: statusFilter || undefined,
        }),
        tableService.listTables().catch(() => []),
      ]);
      setReservations(resData.reservations || []);
      setSummary(resData.summary || {});
      setTimezone(resData.timezone || 'Asia/Kolkata');
      setTodayKey(resData.todayKey || '');
      setTables(tblData || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load reservations.'));
    } finally {
      setLoading(false);
    }
  }, [search, dateFilter, statusFilter, toast]);

  useEffect(() => {
    const timer = setTimeout(() => loadData(), 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  // Live slot availability lookup inside form modal
  useEffect(() => {
    if (!modalOpen || !form.dateKey || !form.timeSlot) return;
    let active = true;
    reservationService
      .getAvailability({
        dateKey: form.dateKey,
        timeSlot: form.timeSlot,
        durationMinutes: form.durationMinutes || 90,
        guestCount: form.guestCount || 1,
      })
      .then((res) => {
        if (active) setAvailabilityTables(res.tables || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [modalOpen, form.dateKey, form.timeSlot, form.durationMinutes, form.guestCount]);

  const openCreate = () => {
    setEditingRes(null);
    setForm({
      customerName: '',
      customerPhone: '',
      guestCount: '2',
      dateKey: todayKey || new Date().toISOString().slice(0, 10),
      timeSlot: '19:30',
      durationMinutes: '90',
      tableId: tables[0]?._id || '',
      specialRequests: '',
      status: 'CONFIRMED',
    });
    setModalOpen(true);
  };

  const openEdit = (res) => {
    setEditingRes(res);
    setForm({
      customerName: res.customerName || '',
      customerPhone: res.customerPhone || '',
      guestCount: String(res.guestCount || 2),
      dateKey: res.dateKey || todayKey,
      timeSlot: res.timeSlot || '19:30',
      durationMinutes: String(res.durationMinutes || 90),
      tableId: res.tableId?._id || res.tableId || '',
      specialRequests: res.specialRequests || '',
      status: res.status || 'PENDING',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        customerName: form.customerName,
        customerPhone: form.customerPhone,
        guestCount: Number(form.guestCount),
        dateKey: form.dateKey,
        timeSlot: form.timeSlot,
        durationMinutes: Number(form.durationMinutes || 90),
        tableId: form.tableId,
        specialRequests: form.specialRequests,
      };
      if (editingRes) {
        await reservationService.updateReservation(editingRes._id, payload);
        toast.success(`Updated reservation ${editingRes.reservationNumber}.`);
      } else {
        await reservationService.createReservation({
          ...payload,
          status: form.status === 'PENDING' ? 'PENDING' : 'CONFIRMED',
        });
        toast.success(`Reservation booked for ${payload.customerName}.`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save reservation.'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (res, status) => {
    try {
      await reservationService.updateStatus(res._id, status);
      toast.success(`Reservation ${res.reservationNumber} marked as ${status}.`);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update reservation status.'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await reservationService.deleteReservation(deleteTarget._id);
      toast.success(`Deleted reservation ${deleteTarget.reservationNumber}.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to delete reservation.'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <PageLoader label="Loading table reservations..." />;

  const slotTables = availabilityTables.length > 0 ? availabilityTables : tables;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Table Reservation Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Prevent overlapping table bookings, verify seating capacity, and sync statuses in{' '}
            <span className="font-medium text-slate-700">{timezone}</span>.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New Reservation
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Today's Reservations"
          value={summary.todayTotal ?? 0}
          subtitle={todayKey || 'Today'}
          icon={CalendarCheck}
          accent="indigo"
        />
        <StatCard
          title="Confirmed Today"
          value={summary.todayConfirmed ?? 0}
          subtitle="Tables reserved cleanly"
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Pending Confirmation"
          value={summary.todayPending ?? 0}
          subtitle="Awaiting staff confirm"
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Total Bookings"
          value={summary.totalReservations ?? 0}
          subtitle="All-time reservation log"
          icon={Users}
          accent="slate"
        />
      </div>

      <Card>
        <CardHeader
          title="Reservations & History"
          description="Search by guest, phone, table, or booking number and filter by date or status."
        />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <Input
                placeholder="Search customer, phone, reservation #, table..."
                icon={Search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'PENDING', label: 'Pending' },
                { value: 'CONFIRMED', label: 'Confirmed' },
                { value: 'COMPLETED', label: 'Completed' },
                { value: 'CANCELLED', label: 'Cancelled' },
                { value: 'NO_SHOW', label: 'No Show' },
              ]}
            />
          </div>

          {reservations.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title="No reservations found"
              description="Book your first table reservation with automatic capacity and double-booking validation."
              action={<Button onClick={openCreate}>Create Reservation</Button>}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Booking #</th>
                    <th className="px-4 py-3">Guest Details</th>
                    <th className="px-4 py-3">Date &amp; Time</th>
                    <th className="px-4 py-3">Guests</th>
                    <th className="px-4 py-3">Table</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {reservations.map((res) => {
                    const badge = STATUS_BADGE[res.status] || {
                      label: res.status,
                      variant: 'slate',
                    };
                    const isMutable = ['PENDING', 'CONFIRMED'].includes(res.status);
                    return (
                      <tr key={res._id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-700">
                          {res.reservationNumber}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{res.customerName}</p>
                          <p className="text-xs text-slate-500">{res.customerPhone}</p>
                          {res.specialRequests && (
                            <p className="mt-0.5 text-xs italic text-amber-700">
                              Note: {res.specialRequests}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <p className="font-semibold">{res.dateKey}</p>
                          <p className="text-slate-500">
                            {res.timeSlot} ({res.durationMinutes} min)
                          </p>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-800">
                          {res.guestCount}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="slate">
                            Table {res.tableId?.tableNumber || res.tableNumber} (Cap{' '}
                            {res.tableId?.seatingCapacity || '?'})
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {res.status === 'PENDING' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleStatusChange(res, 'CONFIRMED')}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                Confirm
                              </Button>
                            )}
                            {res.status === 'CONFIRMED' && (
                              <>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleStatusChange(res, 'COMPLETED')}
                                >
                                  Complete
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleStatusChange(res, 'NO_SHOW')}
                                >
                                  No-Show
                                </Button>
                              </>
                            )}
                            {isMutable && (
                              <>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => openEdit(res)}
                                  title="Edit Reservation"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleStatusChange(res, 'CANCELLED')}
                                  title="Cancel Reservation"
                                >
                                  <XCircle className="h-3.5 w-3.5 text-rose-600" />
                                </Button>
                              </>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(res)}
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-rose-600" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRes ? `Edit Reservation ${editingRes.reservationNumber}` : 'Create Table Reservation'}
        description={`Conflict & capacity checked in ${timezone}`}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Customer Name"
              required
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
            />
            <Input
              label="Customer Phone"
              required
              value={form.customerPhone}
              onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
            />
            <Input
              label="Reservation Date"
              type="date"
              required
              value={form.dateKey}
              onChange={(e) => setForm({ ...form, dateKey: e.target.value })}
            />
            <Input
              label="Reservation Time"
              type="time"
              required
              value={form.timeSlot}
              onChange={(e) => setForm({ ...form, timeSlot: e.target.value })}
            />
            <Input
              label="Number of Guests"
              type="number"
              min="1"
              max="50"
              required
              value={form.guestCount}
              onChange={(e) => setForm({ ...form, guestCount: e.target.value })}
            />
            <Input
              label="Duration (mins)"
              type="number"
              min="30"
              max="360"
              required
              value={form.durationMinutes}
              onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
            />
          </div>

          <Select
            label="Select Table"
            required
            value={form.tableId}
            onChange={(e) => setForm({ ...form, tableId: e.target.value })}
            options={[
              { value: '', label: 'Select Restaurant Table' },
              ...slotTables.map((t) => {
                let tag = `Cap ${t.seatingCapacity}`;
                if (t.conflictingReservation && t.conflictingReservation._id !== editingRes?._id) {
                  tag += ` · BOOKED (${t.conflictingReservation.timeSlot})`;
                } else if (t.capacityOk === false) {
                  tag += ' · Too Small';
                } else {
                  tag += ' · Available';
                }
                return {
                  value: t._id,
                  label: `Table ${t.tableNumber} (${t.section}) — ${tag}`,
                };
              }),
            ]}
          />

          {!editingRes && (
            <Select
              label="Initial Status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              options={[
                { value: 'CONFIRMED', label: 'Confirmed' },
                { value: 'PENDING', label: 'Pending' },
              ]}
            />
          )}

          <Input
            label="Special Requests (Optional)"
            value={form.specialRequests}
            onChange={(e) => setForm({ ...form, specialRequests: e.target.value })}
            placeholder="Window seating, birthday setup, high chair..."
          />

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingRes ? 'Save Reservation' : 'Book Table'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Reservation"
        message={`Permanently remove reservation ${deleteTarget?.reservationNumber} for ${deleteTarget?.customerName}?`}
        confirmLabel="Delete Reservation"
        loading={deleting}
      />
    </div>
  );
}
