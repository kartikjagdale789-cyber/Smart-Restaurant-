import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Armchair,
  CalendarOff,
  ChefHat,
  Edit2,
  Eye,
  Plus,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { StatCard } from '../../components/ui/StatCard';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { employeeService } from '../../services/employeeService';
import { kitchenService } from '../../services/kitchenService';
import { tableService } from '../../services/tableService';
import {
  extractApiError,
  formatDate,
  formatDateTime,
  getInitials,
} from '../../utils/formatters';
import {
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
  getAssignableRoles,
} from '../../utils/roles';

const DEPARTMENTS = [
  'Management',
  'Front of House',
  'Kitchen',
  'Billing & POS',
  'Inventory & Procurement',
  'General',
];

const EMPTY_FORM = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  role: 'waiter',
  employeeCode: '',
  department: 'Front of House',
  designation: '',
  address: '',
  joiningDate: new Date().toISOString().slice(0, 10),
  employmentStatus: 'active',
  notes: '',
};

export function EmployeesPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const assignableRoles = getAssignableRoles(currentUser?.role);

  const [tab, setTab] = useState('directory');
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState([]);
  const [summary, setSummary] = useState({
    totalEmployees: 0,
    activeEmployees: 0,
    onDutyCount: 0,
    onLeaveCount: 0,
  });
  const [activityLogs, setActivityLogs] = useState([]);
  const [tables, setTables] = useState([]);
  const [stations, setStations] = useState([]);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [detailModal, setDetailModal] = useState({ open: false, data: null, loading: false });
  const [assignModal, setAssignModal] = useState({
    open: false,
    emp: null,
    assignedTableIds: [],
    assignedStationIds: [],
    saving: false,
  });

  const loadData = useCallback(async () => {
    try {
      const [empData, actData, tblList, stData] = await Promise.all([
        employeeService.listEmployees({
          search: search.trim() || undefined,
          role: roleFilter || undefined,
          department: deptFilter || undefined,
          employmentStatus: statusFilter || undefined,
        }),
        employeeService.listActivity({ limit: 50 }),
        tableService.listTables().catch(() => []),
        kitchenService.listStations().catch(() => ({ stations: [] })),
      ]);
      setEmployees(empData.employees || []);
      setSummary(empData.summary || {});
      setActivityLogs(actData.logs || []);
      setTables(tblList || []);
      setStations(stData.stations || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load employee directory.'));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, deptFilter, statusFilter, toast]);

  useEffect(() => {
    const timer = setTimeout(() => loadData(), 150);
    return () => clearTimeout(timer);
  }, [loadData]);

  const openCreate = () => {
    setEditingEmp(null);
    setForm({ ...EMPTY_FORM, role: assignableRoles[0] || 'waiter' });
    setFormOpen(true);
  };

  const openEdit = (emp) => {
    setEditingEmp(emp);
    setForm({
      fullName: emp.fullName || '',
      email: emp.email || '',
      phone: emp.phone || '',
      password: '',
      role: emp.role || 'waiter',
      employeeCode: emp.employeeCode || '',
      department: emp.department || 'General',
      designation: emp.designation || '',
      address: emp.address || '',
      joiningDate: emp.joiningDate ? new Date(emp.joiningDate).toISOString().slice(0, 10) : '',
      employmentStatus: emp.employmentStatus || 'active',
      notes: emp.notes || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingEmp) {
        const { password: _ignored, ...updatePayload } = form;
        if (editingEmp._id === currentUser?._id) delete updatePayload.role;
        await employeeService.updateEmployee(editingEmp._id, updatePayload);
        toast.success(`Updated employee profile for ${form.fullName}.`);
      } else {
        await employeeService.createEmployee(form);
        toast.success(`Added employee ${form.fullName}.`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to save employee.'));
    } finally {
      setSaving(false);
    }
  };

  const openProfile = async (emp) => {
    setDetailModal({ open: true, data: null, loading: true });
    try {
      const data = await employeeService.getEmployee(emp._id);
      setDetailModal({ open: true, data, loading: false });
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load profile.'));
      setDetailModal({ open: false, data: null, loading: false });
    }
  };

  const openAssignments = (emp) => {
    setAssignModal({
      open: true,
      emp,
      assignedTableIds: (emp.assignedTables || []).map((t) => t._id),
      assignedStationIds: (emp.assignedStations || []).map((s) => s._id),
      saving: false,
    });
  };

  const handleSaveAssignments = async (e) => {
    e.preventDefault();
    if (!assignModal.emp) return;
    setAssignModal((prev) => ({ ...prev, saving: true }));
    try {
      await employeeService.updateAssignments(assignModal.emp._id, {
        assignedTableIds: assignModal.assignedTableIds,
        assignedStationIds: assignModal.assignedStationIds,
      });
      toast.success(`Updated table/station assignments for ${assignModal.emp.fullName}.`);
      setAssignModal({ open: false, emp: null, assignedTableIds: [], assignedStationIds: [], saving: false });
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update staff assignments.'));
      setAssignModal((prev) => ({ ...prev, saving: false }));
    }
  };

  const handleStatusChange = async (emp, nextStatus) => {
    try {
      await employeeService.toggleStatus(emp._id, nextStatus);
      toast.success(`${emp.fullName} marked as ${nextStatus.replace('_', ' ')}.`);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not change employment status.'));
    }
  };

  if (loading) return <PageLoader label="Loading employee management..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Employee Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Unified staff directory linked directly to user authentication, roles, table assignments, and kitchen stations.
          </p>
        </div>
        {assignableRoles.length > 0 && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Employees"
          value={summary.totalEmployees ?? 0}
          subtitle="Linked staff accounts"
          icon={Users}
          accent="indigo"
        />
        <StatCard
          title="Active Employees"
          value={summary.activeEmployees ?? 0}
          subtitle="Enabled for operations"
          icon={UserCheck}
          accent="emerald"
        />
        <StatCard
          title="Employees on Duty"
          value={summary.onDutyCount ?? 0}
          subtitle="Currently checked in today"
          icon={Activity}
          accent="amber"
        />
        <StatCard
          title="Employees on Leave"
          value={summary.onLeaveCount ?? 0}
          subtitle="Leave status marked"
          icon={CalendarOff}
          accent="slate"
        />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('directory')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'directory' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="h-4 w-4" />
          Employee Profiles ({employees.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('activity')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'activity' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Activity className="h-4 w-4" />
          Activity History ({activityLogs.length})
        </button>
      </div>

      {tab === 'directory' ? (
        <Card>
          <CardHeader
            title="Staff Directory & Assignments"
            description="Assign roles, departments, dining tables, and kitchen stations."
          />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <Input
                placeholder="Search name, email, phone..."
                icon={Search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Roles' },
                  ...Object.entries(ROLE_LABELS).map(([k, v]) => ({ value: k, label: v })),
                ]}
              />
              <Select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Departments' },
                  ...DEPARTMENTS.map((d) => ({ value: d, label: d })),
                ]}
              />
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Employment Statuses' },
                  { value: 'active', label: 'Active' },
                  { value: 'on_leave', label: 'On Leave' },
                  { value: 'inactive', label: 'Inactive' },
                ]}
              />
            </div>

            {employees.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No employees match filters"
                description="Add staff members or adjust your filters."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Role & Dept</th>
                      <th className="px-4 py-3">Assignments</th>
                      <th className="px-4 py-3">Duty / Status</th>
                      <th className="px-4 py-3">Joining Date</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {employees.map((emp) => (
                      <tr key={emp._id}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                              {getInitials(emp.fullName)}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">{emp.fullName}</p>
                              <p className="text-xs text-slate-500">
                                {emp.employeeCode} · {emp.phone}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={ROLE_BADGE_VARIANTS[emp.role] || 'slate'}>
                            {ROLE_LABELS[emp.role] || emp.role}
                          </Badge>
                          <p className="mt-1 text-xs text-slate-500">{emp.department}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {emp.assignedTables?.length > 0 && (
                            <p className="flex items-center gap-1">
                              <Armchair className="h-3.5 w-3.5 text-emerald-600" />
                              Tables: {emp.assignedTables.map((t) => t.tableNumber).join(', ')}
                            </p>
                          )}
                          {emp.assignedStations?.length > 0 && (
                            <p className="flex items-center gap-1">
                              <ChefHat className="h-3.5 w-3.5 text-amber-600" />
                              Stations: {emp.assignedStations.map((s) => s.name).join(', ')}
                            </p>
                          )}
                          {emp.assignedTables?.length === 0 && emp.assignedStations?.length === 0 && (
                            <span className="text-slate-400">No assignments</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <Badge
                              variant={
                                emp.employmentStatus === 'active'
                                  ? 'emerald'
                                  : emp.employmentStatus === 'on_leave'
                                  ? 'amber'
                                  : 'rose'
                              }
                            >
                              {emp.employmentStatus.replace('_', ' ')}
                            </Badge>
                            {emp.onDuty && <Badge variant="indigo">On Duty</Badge>}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {formatDate(emp.joiningDate)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openProfile(emp)}
                              title="View Profile"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openAssignments(emp)}
                            >
                              Assign
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEdit(emp)}
                              title="Edit Employee"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            {emp._id !== currentUser?._id && (
                              <Select
                                className="!py-1 !text-xs"
                                value={emp.employmentStatus}
                                onChange={(e) => handleStatusChange(emp, e.target.value)}
                                options={[
                                  { value: 'active', label: 'Active' },
                                  { value: 'on_leave', label: 'On Leave' },
                                  { value: 'inactive', label: 'Inactive' },
                                ]}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader
            title="Employee Activity History"
            description="Audit log of staff profile updates, attendance, shifts, inventory actions, and reservations."
          />
          <CardBody>
            {activityLogs.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No activity recorded yet"
                description="Operational actions performed by staff will appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {activityLogs.map((log) => (
                  <div key={log._id} className="flex items-start justify-between gap-4 py-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{log.summary}</p>
                      <p className="mt-0.5 text-slate-500">
                        Actor: {log.actorName} ({ROLE_LABELS[log.actorRole] || log.actorRole}) ·{' '}
                        <span className="font-mono">{log.action}</span>
                      </p>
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

      {/* Add / Edit Employee Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingEmp ? `Edit Employee: ${editingEmp.fullName}` : 'Add Employee & Auth Account'}
        description="Creates or updates the unified RestaurantOS User + Employee Profile."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full Name"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
            />
            <Input
              label="Email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="Phone Number"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            {!editingEmp && (
              <Input
                label="Initial Login Password"
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            )}
            <Select
              label="Assigned Role"
              disabled={editingEmp?._id === currentUser?._id}
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              options={
                editingEmp && !assignableRoles.includes(form.role)
                  ? [{ value: form.role, label: ROLE_LABELS[form.role] || form.role }]
                  : assignableRoles.map((r) => ({ value: r, label: ROLE_LABELS[r] || r }))
              }
            />
            <Select
              label="Department"
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              options={DEPARTMENTS.map((d) => ({ value: d, label: d }))}
            />
            <Input
              label="Employee ID / Code"
              value={form.employeeCode}
              onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
              placeholder="Auto-generated if left blank"
            />
            <Input
              label="Designation"
              value={form.designation}
              onChange={(e) => setForm({ ...form, designation: e.target.value })}
              placeholder="e.g., Senior Sous Chef"
            />
            <Input
              label="Joining Date"
              type="date"
              value={form.joiningDate}
              onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
            />
            <Select
              label="Employment Status"
              value={form.employmentStatus}
              onChange={(e) => setForm({ ...form, employmentStatus: e.target.value })}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'on_leave', label: 'On Leave' },
                { value: 'inactive', label: 'Inactive' },
              ]}
            />
          </div>
          <Input
            label="Address"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingEmp ? 'Save Employee' : 'Create Employee'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Staff Table & Kitchen Station Assignment Modal */}
      <Modal
        isOpen={assignModal.open}
        onClose={() =>
          setAssignModal({
            open: false,
            emp: null,
            assignedTableIds: [],
            assignedStationIds: [],
            saving: false,
          })
        }
        title={`Assignments — ${assignModal.emp?.fullName || ''}`}
        description="Assign Waiters to Dining Tables and Kitchen Employees to Kitchen Stations."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveAssignments} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-900">
              Assigned Dining Tables
            </label>
            <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
              {tables.map((t) => {
                const checked = assignModal.assignedTableIds.includes(t._id);
                return (
                  <label key={t._id} className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...assignModal.assignedTableIds, t._id]
                          : assignModal.assignedTableIds.filter((id) => id !== t._id);
                        setAssignModal((p) => ({ ...p, assignedTableIds: next }));
                      }}
                    />
                    <span>
                      Table {t.tableNumber} ({t.section}, Cap {t.seatingCapacity})
                    </span>
                  </label>
                );
              })}
              {tables.length === 0 && (
                <p className="text-xs text-slate-400">No tables configured yet.</p>
              )}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold text-slate-900">
              Assigned Kitchen Stations (KDS)
            </label>
            <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
              {stations.map((st) => {
                const checked = assignModal.assignedStationIds.includes(st._id);
                return (
                  <label key={st._id} className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...assignModal.assignedStationIds, st._id]
                          : assignModal.assignedStationIds.filter((id) => id !== st._id);
                        setAssignModal((p) => ({ ...p, assignedStationIds: next }));
                      }}
                    />
                    <span>{st.name}</span>
                  </label>
                );
              })}
              {stations.length === 0 && (
                <p className="text-xs text-slate-400">No kitchen stations found.</p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="secondary"
              type="button"
              onClick={() =>
                setAssignModal({
                  open: false,
                  emp: null,
                  assignedTableIds: [],
                  assignedStationIds: [],
                  saving: false,
                })
              }
            >
              Cancel
            </Button>
            <Button type="submit" loading={assignModal.saving}>
              Save Assignments
            </Button>
          </div>
        </form>
      </Modal>

      {/* Profile Detail Modal */}
      <Modal
        isOpen={detailModal.open}
        onClose={() => setDetailModal({ open: false, data: null, loading: false })}
        title={detailModal.data?.employee?.fullName || 'Employee Profile'}
        maxWidth="max-w-2xl"
      >
        {detailModal.loading ? (
          <p className="text-sm text-slate-500">Loading profile...</p>
        ) : (
          detailModal.data?.employee && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
                <div>
                  <p className="text-slate-500">Employee ID</p>
                  <p className="font-bold text-slate-900">
                    {detailModal.data.employee.employeeCode}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Role</p>
                  <p className="font-semibold text-slate-900">
                    {ROLE_LABELS[detailModal.data.employee.role]}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Department</p>
                  <p className="font-semibold text-slate-900">
                    {detailModal.data.employee.department}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Phone</p>
                  <p className="font-semibold text-slate-900">
                    {detailModal.data.employee.phone}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Email</p>
                  <p className="font-semibold text-slate-900">
                    {detailModal.data.employee.email}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Joining Date</p>
                  <p className="font-semibold text-slate-900">
                    {formatDate(detailModal.data.employee.joiningDate)}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="mb-1.5 text-sm font-semibold text-slate-900">Recent Attendance</h4>
                {(detailModal.data.recentAttendance || []).length === 0 ? (
                  <p className="text-slate-400">No attendance history yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detailModal.data.recentAttendance.slice(0, 5).map((a) => (
                      <div
                        key={a._id}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2"
                      >
                        <span className="font-medium text-slate-800">{a.dateKey}</span>
                        <span className="text-slate-500">
                          In: {formatDateTime(a.checkInAt)} · Out:{' '}
                          {a.checkOutAt ? formatDateTime(a.checkOutAt) : 'Active'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
