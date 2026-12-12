import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Edit2, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { employeeService } from '../../services/employeeService';
import { extractApiError } from '../../utils/formatters';
import { PERMISSIONS, ROLE_LABELS, hasUserPermission } from '../../utils/roles';

export function ShiftsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canManage = hasUserPermission(user, PERMISSIONS.MANAGE_EMPLOYEES);

  const todayIso = new Date().toISOString().slice(0, 10);
  const weekAheadIso = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10);

  const [loading, setLoading] = useState(true);
  const [shifts, setShifts] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [fromDate, setFromDate] = useState(todayIso);
  const [toDate, setToDate] = useState(weekAheadIso);
  const [employeeFilter, setEmployeeFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    employeeUserId: '',
    title: 'Morning Shift',
    dateKey: todayIso,
    startTime: '09:00',
    endTime: '17:00',
    notes: '',
    status: 'scheduled',
  });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [shiftData, empData] = await Promise.all([
        employeeService.listShifts({
          from: fromDate || undefined,
          to: toDate || undefined,
          employeeUserId: employeeFilter || undefined,
        }),
        canManage ? employeeService.listEmployees() : Promise.resolve({ employees: [] }),
      ]);
      setShifts(shiftData.shifts || []);
      setEmployees(empData.employees || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load shifts schedule.'));
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, employeeFilter, canManage, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditingShift(null);
    const activeEmp = employees.find((e) => e.employmentStatus === 'active');
    setForm({
      employeeUserId: activeEmp?._id || '',
      title: 'Evening Shift',
      dateKey: todayIso,
      startTime: '14:00',
      endTime: '22:00',
      notes: '',
      status: 'scheduled',
    });
    setModalOpen(true);
  };

  const openEdit = (shift) => {
    setEditingShift(shift);
    setForm({
      employeeUserId: shift.employeeUserId?._id || shift.employeeUserId || '',
      title: shift.title || 'Regular Shift',
      dateKey: shift.dateKey || todayIso,
      startTime: shift.startTime || '09:00',
      endTime: shift.endTime || '17:00',
      notes: shift.notes || '',
      status: shift.status || 'scheduled',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingShift) {
        await employeeService.updateShift(editingShift._id, form);
        toast.success('Shift updated successfully.');
      } else {
        await employeeService.createShift(form);
        toast.success('Shift scheduled successfully.');
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save shift.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await employeeService.deleteShift(deleteTarget._id);
      toast.success('Shift removed.');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not remove shift.'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <PageLoader label="Loading employee shifts..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Shift Management &amp; Roster
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Plan daily and weekly employee shifts with automatic overlapping-schedule conflict prevention.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Assign Shift
          </Button>
        )}
      </div>

      <Card>
        <CardHeader
          title="Daily & Weekly Shift Schedule"
          description="Filter schedule by date range or team member."
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setFromDate(todayIso);
                  setToDate(todayIso);
                }}
              >
                Today
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setFromDate(todayIso);
                  setToDate(weekAheadIso);
                }}
              >
                Next 7 Days
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                  setEmployeeFilter('');
                }}
              >
                All
              </Button>
            </div>
          }
        />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input
              label="From Date"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <Input
              label="To Date"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
            {canManage && (
              <Select
                label="Employee"
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Employees' },
                  ...employees.map((e) => ({ value: e._id, label: e.fullName })),
                ]}
              />
            )}
          </div>

          {shifts.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No shifts scheduled in this range"
              description="Assign shifts to staff members to organize floor, kitchen, and cashier coverage."
              action={canManage && <Button onClick={openCreate}>Create First Shift</Button>}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Time Window</th>
                    <th className="px-4 py-3">Shift Title</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Notes</th>
                    {canManage && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {shifts.map((shift) => (
                    <tr key={shift._id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                        {shift.dateKey}
                      </td>
                      <td className="px-4 py-3 font-medium text-indigo-700">
                        {shift.startTime} – {shift.endTime}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{shift.title}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">
                          {shift.employeeUserId?.fullName || 'Employee'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {ROLE_LABELS[shift.employeeUserId?.role] || shift.employeeUserId?.role}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            shift.status === 'scheduled'
                              ? 'indigo'
                              : shift.status === 'completed'
                              ? 'emerald'
                              : 'rose'
                          }
                        >
                          {shift.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{shift.notes || '—'}</td>
                      {canManage && (
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button size="sm" variant="ghost" onClick={() => openEdit(shift)}>
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(shift)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingShift ? 'Edit Employee Shift' : 'Assign New Shift'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Select
            label="Employee"
            required
            value={form.employeeUserId}
            onChange={(e) => setForm({ ...form, employeeUserId: e.target.value })}
            options={[
              { value: '', label: 'Select Active Employee' },
              ...employees
                .filter((e) => e.employmentStatus !== 'inactive')
                .map((e) => ({
                  value: e._id,
                  label: `${e.fullName} (${ROLE_LABELS[e.role] || e.role})`,
                })),
            ]}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Shift Title"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <Input
              label="Shift Date"
              type="date"
              required
              value={form.dateKey}
              onChange={(e) => setForm({ ...form, dateKey: e.target.value })}
            />
            <Input
              label="Start Time"
              type="time"
              required
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
            />
            <Input
              label="End Time"
              type="time"
              required
              value={form.endTime}
              onChange={(e) => setForm({ ...form, endTime: e.target.value })}
            />
          </div>
          {editingShift && (
            <Select
              label="Status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              options={[
                { value: 'scheduled', label: 'Scheduled' },
                { value: 'completed', label: 'Completed' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
          )}
          <Input
            label="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingShift ? 'Update Shift' : 'Create Shift'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Shift"
        message={`Remove shift '${deleteTarget?.title}' on ${deleteTarget?.dateKey}?`}
        confirmLabel="Remove Shift"
        loading={deleting}
      />
    </div>
  );
}
