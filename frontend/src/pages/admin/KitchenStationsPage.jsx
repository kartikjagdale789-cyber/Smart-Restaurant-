import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChefHat,
  Clock,
  Edit2,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { kitchenService } from '../../services/kitchenService';
import { userService } from '../../services/userService';
import { extractApiError } from '../../utils/formatters';

export function KitchenStationsPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [stations, setStations] = useState([]);
  const [unassignedDishes, setUnassignedDishes] = useState([]);
  const [kitchenStaff, setKitchenStaff] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    defaultPreparationTime: 15,
    assignedEmployees: [],
    isActive: true,
    isDefault: false,
  });

  const canManage = ['super_admin', 'restaurant_owner', 'manager'].includes(user?.role);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [stationRes, usersRes] = await Promise.all([
        kitchenService.listStations(),
        canManage
          ? userService.listUsers({ limit: 100, status: 'active' })
          : Promise.resolve({ users: [] }),
      ]);
      setStations(stationRes.stations || []);
      setUnassignedDishes(stationRes.unassignedDishes || []);
      setKitchenStaff(
        (usersRes.users || []).filter((u) =>
          ['kitchen_staff', 'manager', 'restaurant_owner'].includes(u.role)
        )
      );
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load kitchen stations.'));
    } finally {
      setLoading(false);
    }
  }, [canManage, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      defaultPreparationTime: 15,
      assignedEmployees: [],
      isActive: true,
      isDefault: false,
    });
    setModalOpen(true);
  };

  const openEdit = (station) => {
    setEditing(station);
    setForm({
      name: station.name || '',
      description: station.description || '',
      defaultPreparationTime: station.defaultPreparationTime ?? 15,
      assignedEmployees: (station.assignedEmployees || []).map((e) => e._id || e),
      isActive: Boolean(station.isActive),
      isDefault: Boolean(station.isDefault),
    });
    setModalOpen(true);
  };

  const toggleEmployee = (empId) => {
    setForm((prev) => ({
      ...prev,
      assignedEmployees: prev.assignedEmployees.includes(empId)
        ? prev.assignedEmployees.filter((id) => id !== empId)
        : [...prev.assignedEmployees, empId],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        defaultPreparationTime: Number(form.defaultPreparationTime || 15),
        assignedEmployees: form.assignedEmployees,
        isActive: form.isActive,
        isDefault: form.isDefault,
      };
      if (editing) {
        await kitchenService.updateStation(editing._id, payload);
        toast.success(`Updated '${payload.name}'.`);
      } else {
        await kitchenService.createStation(payload);
        toast.success(`Created '${payload.name}'.`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to save kitchen station.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (station) => {
    try {
      await kitchenService.updateStation(station._id, { isActive: !station.isActive });
      toast.success(
        `${station.name} ${station.isActive ? 'deactivated' : 'activated'}.`
      );
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update station status.'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await kitchenService.deleteStation(deleteTarget._id);
      toast.success(`Deleted '${deleteTarget.name}'.`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      toast.error(extractApiError(err, 'Cannot delete station.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Kitchen Station Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure cooking stations, assign kitchen staff, and manage automated dish routing.
          </p>
        </div>
        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Station
          </Button>
        )}
      </div>

      {unassignedDishes.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              {unassignedDishes.length} Menu Item(s) Have Unmatched Kitchen Stations
            </p>
            <p className="mt-0.5 text-xs">
              Dishes such as{' '}
              <strong>
                {unassignedDishes
                  .slice(0, 3)
                  .map((d) => d.name)
                  .join(', ')}
              </strong>{' '}
              will automatically route to your default fallback station when sent to the kitchen.
            </p>
          </div>
        </div>
      )}

      <Card>
        <CardBody>
          {loading ? (
            <PageLoader label="Loading kitchen stations..." />
          ) : stations.length === 0 ? (
            <EmptyState
              icon={ChefHat}
              title="No kitchen stations found"
              description="Add stations like Indian Kitchen, Chinese Kitchen, Pizza Station, and Beverage Counter."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {stations.map((station) => (
                <div
                  key={station._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-slate-900">
                            {station.name}
                          </h3>
                          {station.isDefault && <Badge variant="indigo">Default</Badge>}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {station.description || 'Dedicated preparation station'}
                        </p>
                      </div>
                      <Badge variant={station.isActive ? 'emerald' : 'rose'}>
                        {station.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>

                    <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-xl bg-slate-50 p-2.5 text-center text-xs">
                      <div>
                        <p className="font-bold text-amber-600">
                          {station.ticketCounts?.NEW ?? 0}
                        </p>
                        <p className="text-[10px] text-slate-500">New</p>
                      </div>
                      <div>
                        <p className="font-bold text-indigo-600">
                          {station.ticketCounts?.ACCEPTED ?? 0}
                        </p>
                        <p className="text-[10px] text-slate-500">Accepted</p>
                      </div>
                      <div>
                        <p className="font-bold text-sky-600">
                          {station.ticketCounts?.PREPARING ?? 0}
                        </p>
                        <p className="text-[10px] text-slate-500">Preparing</p>
                      </div>
                      <div>
                        <p className="font-bold text-emerald-600">
                          {station.ticketCounts?.READY ?? 0}
                        </p>
                        <p className="text-[10px] text-slate-500">Ready</p>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        Default Prep Time:{' '}
                        <strong>{station.defaultPreparationTime} mins</strong>
                      </p>
                      <div className="flex items-start gap-1.5">
                        <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>
                          {station.assignedEmployees?.length > 0
                            ? station.assignedEmployees.map((e) => e.fullName).join(', ')
                            : 'No staff assigned yet'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {canManage && (
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleToggleActive(station)}
                      >
                        {station.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(station)}>
                          <Edit2 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        {!station.isDefault && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-rose-600 hover:bg-rose-50"
                            onClick={() => setDeleteTarget(station)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Create Kitchen Station'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Station Name"
            name="name"
            placeholder="e.g. Grill & BBQ Station"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            required
          />

          <Input
            label="Description"
            name="description"
            placeholder="Dishes handled at this station..."
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          />

          <Input
            label="Default Preparation Time (mins)"
            name="defaultPreparationTime"
            type="number"
            min="1"
            max="180"
            value={form.defaultPreparationTime}
            onChange={(e) =>
              setForm((p) => ({ ...p, defaultPreparationTime: e.target.value }))
            }
            required
          />

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-700">
              Assigned Kitchen Staff
            </label>
            {kitchenStaff.length === 0 ? (
              <p className="text-xs text-slate-500">
                No active kitchen staff accounts found. Add Kitchen Staff users under User Management.
              </p>
            ) : (
              <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5">
                {kitchenStaff.map((emp) => (
                  <label
                    key={emp._id}
                    className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50"
                  >
                    <span className="font-medium text-slate-800">
                      {emp.fullName} <span className="text-slate-400">({emp.role})</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={form.assignedEmployees.includes(emp._id)}
                      onChange={() => toggleEmployee(emp._id)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Station Active
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm((p) => ({ ...p, isDefault: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Default Fallback Station
            </label>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Changes' : 'Create Station'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Kitchen Station"
        message={`Delete '${deleteTarget?.name}'? Stations with active tickets cannot be deleted.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
