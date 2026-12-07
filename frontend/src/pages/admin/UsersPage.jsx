import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Edit2,
  Power,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { UserFormModal } from '../../components/common/UserFormModal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { userService } from '../../services/userService';
import { extractApiError, formatDate, getInitials } from '../../utils/formatters';
import {
  PERMISSIONS,
  ROLE_BADGE_VARIANTS,
  ROLE_LABELS,
  getAssignableRoles,
  hasUserPermission,
} from '../../utils/roles';

export function UsersPage() {
  const { user: currentUser, restaurant } = useAuth();
  const toast = useToast();

  const canCreate = hasUserPermission(currentUser, PERMISSIONS.CREATE_USERS);
  const canUpdate = hasUserPermission(currentUser, PERMISSIONS.UPDATE_USERS);
  const canToggleStatus = hasUserPermission(currentUser, PERMISSIONS.TOGGLE_USER_STATUS);
  const assignableRoles = getAssignableRoles(currentUser?.role);

  const [users, setUsers] = useState([]);
  const [summary, setSummary] = useState({
    totalEmployees: 0,
    activeEmployees: 0,
    inactiveEmployees: 0,
  });
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await userService.listUsers({
        search: search.trim() || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        limit: 50,
      });
      setUsers(data.users);
      setSummary(data.summary);
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch staff accounts.'));
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  const handleOpenCreate = () => {
    setEditingUser(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (target) => {
    setEditingUser(target);
    setModalOpen(true);
  };

  const handleSaveUser = async (payload) => {
    if (editingUser) {
      await userService.updateUser(editingUser._id, payload);
      toast.success(`Updated ${payload.fullName}'s account.`, 'User Updated');
    } else {
      await userService.createUser(payload);
      toast.success(`Created account for ${payload.fullName}.`, 'Staff Added');
    }
    await fetchUsers();
  };

  const handleToggleStatus = async () => {
    if (!confirmTarget) return;
    const nextStatus = confirmTarget.status === 'active' ? 'inactive' : 'active';
    setStatusUpdating(true);
    try {
      await userService.updateUserStatus(confirmTarget._id, nextStatus);
      toast.success(
        `${confirmTarget.fullName} has been ${nextStatus === 'active' ? 'activated' : 'deactivated'}.`,
        'Status Updated'
      );
      setConfirmTarget(null);
      await fetchUsers();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not update user status.'));
    } finally {
      setStatusUpdating(false);
    }
  };

  const canModifyRow = (target) => {
    if (!currentUser || target._id === currentUser._id) return false;
    if (currentUser.role === 'super_admin') return target.role !== 'super_admin';
    return assignableRoles.includes(target.role);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            User Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage restaurant staff accounts, assign operational roles, and control access status.
          </p>
        </div>

        {canCreate && restaurant && (
          <Button onClick={handleOpenCreate}>
            <UserPlus className="h-4 w-4" />
            Add Staff Member
          </Button>
        )}
      </div>

      {/* Warning if Restaurant isn't created yet */}
      {!restaurant && currentUser?.role !== 'super_admin' && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Building2 className="h-5 w-5 shrink-0 text-amber-600" />
            <p className="text-sm text-amber-900">
              Create your restaurant profile first before adding staff accounts.
            </p>
          </div>
          <Link to="/admin/restaurant">
            <Button size="sm">Create Restaurant</Button>
          </Link>
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total Staff</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{summary.totalEmployees}</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Active Accounts</p>
          <p className="mt-1 text-xl font-bold text-emerald-600">{summary.activeEmployees}</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Inactive Accounts</p>
          <p className="mt-1 text-xl font-bold text-rose-600">{summary.inactiveEmployees}</p>
        </div>
      </div>

      {/* Filters & Table */}
      <Card>
        <CardBody className="space-y-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, email, or phone..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <Select
              name="roleFilter"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              options={[
                { value: '', label: 'All Roles' },
                ...Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })),
              ]}
            />

            <Select
              name="statusFilter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'active', label: 'Active Only' },
                { value: 'inactive', label: 'Inactive Only' },
              ]}
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {loading ? (
            <PageLoader label="Loading staff directory..." />
          ) : users.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No matching users found"
              description={
                search || roleFilter || statusFilter
                  ? 'Try clearing your search or filter criteria.'
                  : 'Get started by adding your first manager, waiter, cashier, or kitchen staff account.'
              }
              action={
                canCreate &&
                restaurant && (
                  <Button size="sm" onClick={handleOpenCreate}>
                    <UserPlus className="h-4 w-4" />
                    Add Staff Member
                  </Button>
                )
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Employee</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Added</th>
                    <th className="py-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((member) => {
                    const isSelf = member._id === currentUser?._id;
                    const editable = canModifyRow(member);

                    return (
                      <tr key={member._id} className="transition-colors hover:bg-slate-50/80">
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-600">
                              {getInitials(member.fullName)}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">
                                {member.fullName}{' '}
                                {isSelf && (
                                  <span className="ml-1 text-xs font-normal text-indigo-600">
                                    (You)
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-slate-500">{member.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">{member.phone}</td>
                        <td className="px-4 py-3.5">
                          <Badge variant={ROLE_BADGE_VARIANTS[member.role] || 'slate'}>
                            {ROLE_LABELS[member.role] || member.role}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge variant={member.status === 'active' ? 'emerald' : 'rose'}>
                            {member.status === 'active' ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-slate-500">
                          {formatDate(member.createdAt)}
                        </td>
                        <td className="py-3.5 pl-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {canUpdate && editable && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleOpenEdit(member)}
                                title="Edit user"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                            )}
                            {canToggleStatus && editable && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setConfirmTarget(member)}
                                className={
                                  member.status === 'active'
                                    ? 'text-rose-600 hover:bg-rose-50 hover:text-rose-700'
                                    : 'text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700'
                                }
                              >
                                <Power className="h-3.5 w-3.5" />
                                {member.status === 'active' ? 'Deactivate' : 'Activate'}
                              </Button>
                            )}
                            {!editable && (
                              <span className="text-xs text-slate-400">Protected</span>
                            )}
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

      <UserFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveUser}
        actorRole={currentUser?.role}
        editingUser={editingUser}
      />

      <ConfirmDialog
        isOpen={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleToggleStatus}
        loading={statusUpdating}
        variant={confirmTarget?.status === 'active' ? 'danger' : 'primary'}
        title={
          confirmTarget?.status === 'active'
            ? 'Deactivate Staff Account'
            : 'Activate Staff Account'
        }
        message={
          confirmTarget?.status === 'active'
            ? `Are you sure you want to deactivate ${confirmTarget?.fullName}? Their active sessions will be revoked immediately.`
            : `Restore access for ${confirmTarget?.fullName}? They will be able to log in again immediately.`
        }
        confirmLabel={confirmTarget?.status === 'active' ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
