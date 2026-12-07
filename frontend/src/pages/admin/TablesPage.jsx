import { useCallback, useEffect, useState } from 'react';
import {
  Armchair,
  Edit2,
  Plus,
  QrCode,
  Trash2,
  Users,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { TableQrModal } from '../../components/common/TableQrModal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { tableService } from '../../services/tableService';
import { userService } from '../../services/userService';
import { extractApiError } from '../../utils/formatters';
import { TABLE_STATUS_BADGE, TABLE_STATUS_OPTIONS } from '../../utils/menuConstants';
import { PERMISSIONS, hasUserPermission } from '../../utils/roles';

export function TablesPage() {
  const { user } = useAuth();
  const toast = useToast();

  const isStructuralAdmin = ['super_admin', 'restaurant_owner', 'manager'].includes(user?.role);
  const canViewUsers = hasUserPermission(user, PERMISSIONS.VIEW_USERS);

  const [tables, setTables] = useState([]);
  const [waiters, setWaiters] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [qrTable, setQrTable] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    tableNumber: '',
    seatingCapacity: 4,
    section: 'Main Hall',
    assignedWaiterId: '',
    status: 'available',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tableList, usersRes] = await Promise.all([
        tableService.listTables({ status: statusFilter || undefined }),
        canViewUsers
          ? userService.listUsers({ limit: 100, status: 'active' })
          : Promise.resolve({ users: [] }),
      ]);
      setTables(tableList);
      setWaiters(
        (usersRes.users || []).filter((u) =>
          ['waiter', 'manager', 'restaurant_owner'].includes(u.role)
        )
      );
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load restaurant tables.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, canViewUsers, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      tableNumber: `T-${tables.length + 1}`,
      seatingCapacity: 4,
      section: 'Main Hall',
      assignedWaiterId: '',
      status: 'available',
    });
    setModalOpen(true);
  };

  const openEdit = (table) => {
    setEditing(table);
    setForm({
      tableNumber: table.tableNumber || '',
      seatingCapacity: table.seatingCapacity ?? 4,
      section: table.section || 'Main Hall',
      assignedWaiterId: table.assignedWaiterId?._id || '',
      status: table.status || 'available',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        tableNumber: form.tableNumber.trim(),
        seatingCapacity: Number(form.seatingCapacity || 1),
        section: form.section.trim() || 'Main Hall',
        assignedWaiterId: form.assignedWaiterId || null,
        status: form.status,
      };
      if (editing) {
        await tableService.updateTable(editing._id, payload);
        toast.success(`Updated Table ${payload.tableNumber}.`);
      } else {
        await tableService.createTable(payload);
        toast.success(`Created Table ${payload.tableNumber} with a secure QR code.`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to save table.'));
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (table, nextStatus) => {
    try {
      await tableService.updateTable(table._id, { status: nextStatus });
      toast.success(`Table ${table.tableNumber} marked as ${nextStatus}.`);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Could not update table status.'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await tableService.deleteTable(deleteTarget._id);
      toast.success(`Table ${deleteTarget.tableNumber} deleted.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Cannot delete table.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Floor Tables &amp; QR Codes
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Visual dining floor overview, waiter assignments, and downloadable/printable table QR codes.
          </p>
        </div>
        {isStructuralAdmin && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Table
          </Button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {[{ value: '', label: 'All Tables' }, ...TABLE_STATUS_OPTIONS].map((opt) => (
          <Button
            key={opt.value || 'all'}
            size="sm"
            variant={statusFilter === opt.value ? 'primary' : 'secondary'}
            onClick={() => setStatusFilter(opt.value)}
          >
            {opt.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardBody>
          {loading ? (
            <PageLoader label="Loading restaurant floor..." />
          ) : tables.length === 0 ? (
            <EmptyState
              icon={Armchair}
              title="No tables configured"
              description="Add dining tables to generate unique, tamper-proof QR codes for contactless customer ordering."
              action={
                isStructuralAdmin && (
                  <Button size="sm" onClick={openCreate}>
                    <Plus className="h-4 w-4" />
                    Add First Table
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {tables.map((table) => (
                <div
                  key={table._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-lg font-bold text-slate-900">
                            Table {table.tableNumber}
                          </h3>
                          <Badge variant={TABLE_STATUS_BADGE[table.status] || 'slate'}>
                            {table.status}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {table.section} · {table.seatingCapacity} Seats
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setQrTable(table)}
                      >
                        <QrCode className="h-4 w-4" />
                        QR
                      </Button>
                    </div>

                    <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-slate-500">
                          <Users className="h-3.5 w-3.5" />
                          Assigned Waiter
                        </span>
                        <span className="font-medium text-slate-800">
                          {table.assignedWaiterId?.fullName || 'Unassigned'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500">Current Order</span>
                        <span className="font-mono font-medium text-indigo-600">
                          {table.activeOrder ? table.activeOrder.orderNumber : 'None'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <select
                      value={table.status}
                      onChange={(e) => handleQuickStatus(table, e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                    >
                      {TABLE_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          Status: {opt.label}
                        </option>
                      ))}
                    </select>

                    {isStructuralAdmin && (
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(table)}>
                          <Edit2 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={() => setDeleteTarget(table)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Table ${editing.tableNumber}` : 'Add Dining Table'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Table Number"
              name="tableNumber"
              placeholder="e.g. T-1 or VIP-2"
              value={form.tableNumber}
              onChange={(e) => setForm((p) => ({ ...p, tableNumber: e.target.value }))}
              required
            />
            <Input
              label="Seating Capacity"
              name="seatingCapacity"
              type="number"
              min="1"
              max="50"
              value={form.seatingCapacity}
              onChange={(e) => setForm((p) => ({ ...p, seatingCapacity: e.target.value }))}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Section"
              name="section"
              placeholder="Main Hall, Patio, Rooftop"
              value={form.section}
              onChange={(e) => setForm((p) => ({ ...p, section: e.target.value }))}
            />
            <Select
              label="Table Status"
              name="status"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              options={TABLE_STATUS_OPTIONS}
            />
          </div>

          <Select
            label="Assigned Waiter (optional)"
            name="assignedWaiterId"
            value={form.assignedWaiterId}
            onChange={(e) => setForm((p) => ({ ...p, assignedWaiterId: e.target.value }))}
            options={[
              { value: '', label: 'Unassigned' },
              ...waiters.map((w) => ({ value: w._id, label: `${w.fullName} (${w.role})` })),
            ]}
          />

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Table' : 'Create Table & QR'}
            </Button>
          </div>
        </form>
      </Modal>

      <TableQrModal
        isOpen={Boolean(qrTable)}
        onClose={() => setQrTable(null)}
        table={qrTable}
        canManageQr={isStructuralAdmin}
        onChanged={loadData}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Table"
        message={`Delete Table ${deleteTarget?.tableNumber}? Tables with active or pending orders cannot be deleted.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
