import { useCallback, useEffect, useState } from 'react';
import { Clock, LogIn, LogOut } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { employeeService } from '../../services/employeeService';
import { extractApiError, formatDateTime } from '../../utils/formatters';
import { PERMISSIONS, ROLE_LABELS, hasUserPermission } from '../../utils/roles';

export function AttendancePage() {
  const { user } = useAuth();
  const toast = useToast();
  const canManageAll = hasUserPermission(user, PERMISSIONS.MANAGE_EMPLOYEES);

  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState([]);
  const [todayKey, setTodayKey] = useState('');
  const [employees, setEmployees] = useState([]);

  const [dateFilter, setDateFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [attData, empData] = await Promise.all([
        employeeService.listAttendance({
          dateKey: dateFilter || undefined,
          employeeUserId: employeeFilter || undefined,
        }),
        canManageAll ? employeeService.listEmployees() : Promise.resolve({ employees: [] }),
      ]);
      setRecords(attData.records || []);
      setTodayKey(attData.todayKey || '');
      setEmployees(empData.employees || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load attendance records.'));
    } finally {
      setLoading(false);
    }
  }, [dateFilter, employeeFilter, canManageAll, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCheckIn = async () => {
    setSubmitting(true);
    try {
      await employeeService.checkIn({
        employeeUserId: selectedTargetId || undefined,
        notes,
      });
      toast.success('Check-in recorded successfully.');
      setNotes('');
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Check-in failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async () => {
    setSubmitting(true);
    try {
      await employeeService.checkOut({
        employeeUserId: selectedTargetId || undefined,
        notes: notes || undefined,
      });
      toast.success('Check-out recorded successfully.');
      setNotes('');
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Check-out failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader label="Loading attendance tracker..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Attendance Management
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Record daily check-in/check-out in the restaurant timezone ({todayKey || 'Today'}) with duplicate check-in protection.
        </p>
      </div>

      {/* Quick Check-In / Check-Out Panel */}
      <Card>
        <CardHeader
          title="Clock In / Clock Out"
          description="Preventing duplicate daily check-ins and validating active sessions before check-out."
        />
        <CardBody>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4 md:items-end">
            {canManageAll && (
              <Select
                label="Employee"
                value={selectedTargetId}
                onChange={(e) => setSelectedTargetId(e.target.value)}
                options={[
                  { value: '', label: `Self (${user?.fullName})` },
                  ...employees
                    .filter((e) => e.employmentStatus !== 'inactive')
                    .map((e) => ({
                      value: e._id,
                      label: `${e.fullName} (${ROLE_LABELS[e.role] || e.role})`,
                    })),
                ]}
              />
            )}
            <Input
              label="Attendance Note (Optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Shift arrival or handoff note"
            />
            <div className="flex gap-2 md:col-span-2">
              <Button loading={submitting} onClick={handleCheckIn}>
                <LogIn className="h-4 w-4" />
                Check In
              </Button>
              <Button variant="secondary" loading={submitting} onClick={handleCheckOut}>
                <LogOut className="h-4 w-4" />
                Check Out
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Attendance History */}
      <Card>
        <CardHeader
          title="Attendance History"
          description="Filter attendance records by date or employee."
          action={
            <div className="flex flex-wrap gap-2">
              <Input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
              />
              {canManageAll && (
                <Select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                  options={[
                    { value: '', label: 'All Employees' },
                    ...employees.map((e) => ({ value: e._id, label: e.fullName })),
                  ]}
                />
              )}
              {(dateFilter || employeeFilter) && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setDateFilter('');
                    setEmployeeFilter('');
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          }
        />
        <CardBody>
          {records.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No attendance records found"
              description="Click Check In above to begin recording daily staff attendance."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Check-In</th>
                    <th className="px-4 py-3">Check-Out</th>
                    <th className="px-4 py-3">Worked Time</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {records.map((rec) => (
                    <tr key={rec._id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                        {rec.dateKey}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {rec.employeeUserId?.fullName || 'Employee'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {ROLE_LABELS[rec.employeeUserId?.role] || rec.employeeUserId?.role}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDateTime(rec.checkInAt)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {rec.checkOutAt ? formatDateTime(rec.checkOutAt) : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold text-slate-800">
                        {rec.status === 'checked_out'
                          ? `${Math.floor(rec.workedMinutes / 60)}h ${rec.workedMinutes % 60}m`
                          : 'In progress'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={rec.status === 'checked_in' ? 'emerald' : 'slate'}>
                          {rec.status === 'checked_in' ? 'On Duty' : 'Checked Out'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{rec.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
