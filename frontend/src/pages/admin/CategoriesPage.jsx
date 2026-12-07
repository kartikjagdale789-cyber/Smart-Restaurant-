import { useCallback, useEffect, useState } from 'react';
import { Edit2, FolderTree, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ImageUploadField } from '../../components/common/ImageUploadField';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { PageLoader } from '../../components/ui/Spinner';
import { useToast } from '../../hooks/useToast';
import { categoryService } from '../../services/categoryService';
import { extractApiError, extractFieldErrors } from '../../utils/formatters';

export function CategoriesPage() {
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    image: '',
    displayOrder: 0,
    isActive: true,
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    try {
      const data = await categoryService.listCategories();
      setCategories(data);
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to load categories.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      image: '',
      displayOrder: categories.length + 1,
      isActive: true,
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setEditing(cat);
    setForm({
      name: cat.name || '',
      description: cat.description || '',
      image: cat.image || '',
      displayOrder: cat.displayOrder ?? 0,
      isActive: Boolean(cat.isActive),
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || form.name.trim().length < 2) {
      setErrors({ name: 'Category name must be at least 2 characters.' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        image: form.image.trim(),
        displayOrder: Number(form.displayOrder || 0),
        isActive: form.isActive,
      };
      if (editing) {
        await categoryService.updateCategory(editing._id, payload);
        toast.success(`Updated '${payload.name}'.`, 'Category Updated');
      } else {
        await categoryService.createCategory(payload);
        toast.success(`Created '${payload.name}'.`, 'Category Created');
      }
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      setErrors(extractFieldErrors(err));
      toast.error(extractApiError(err, 'Unable to save category.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cat) => {
    try {
      await categoryService.updateCategory(cat._id, { isActive: !cat.isActive });
      toast.success(
        `${cat.name} ${cat.isActive ? 'deactivated' : 'activated'}.`,
        'Status Updated'
      );
      await loadCategories();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update status.'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await categoryService.deleteCategory(deleteTarget._id);
      toast.success(`Deleted '${deleteTarget.name}'.`, 'Category Deleted');
      setDeleteTarget(null);
      await loadCategories();
    } catch (err) {
      toast.error(extractApiError(err, 'Cannot delete category.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Food Categories
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Organize your digital menu into clear, ordered sections for customers.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Category
        </Button>
      </div>

      <Card>
        <CardBody>
          {loading ? (
            <PageLoader label="Loading categories..." />
          ) : categories.length === 0 ? (
            <EmptyState
              icon={FolderTree}
              title="No menu categories yet"
              description="Create categories like Starters, Main Course, Pizza, Beverages, or Desserts."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Create First Category
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {categories.map((cat) => (
                <div
                  key={cat._id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="flex items-start gap-3.5">
                    {cat.image ? (
                      <img
                        src={cat.image}
                        alt={cat.name}
                        className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                        <FolderTree className="h-6 w-6" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-base font-semibold text-slate-900">
                          {cat.name}
                        </h3>
                        <Badge variant={cat.isActive ? 'emerald' : 'rose'}>
                          {cat.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        {cat.description || 'No description provided'}
                      </p>
                      <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                        <span>Order: #{cat.displayOrder}</span>
                        <span>·</span>
                        <span>{cat.itemCount || 0} dishes</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleToggleActive(cat)}
                    >
                      {cat.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(cat)}>
                        <Edit2 className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() => setDeleteTarget(cat)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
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
        title={editing ? 'Edit Category' : 'Add Category'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Category Name"
            name="name"
            placeholder="e.g. Starters"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            error={errors.name}
            required
          />

          <ImageUploadField
            label="Category Image"
            value={form.image}
            onChange={(url) => setForm((p) => ({ ...p, image: url }))}
          />

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Short description shown on the digital menu..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Display Order"
              name="displayOrder"
              type="number"
              min="0"
              value={form.displayOrder}
              onChange={(e) => setForm((p) => ({ ...p, displayOrder: e.target.value }))}
            />
            <label className="mt-7 flex items-center gap-2 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Category Active
            </label>
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Category' : 'Create Category'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Category"
        message={`Are you sure you want to delete '${deleteTarget?.name}'? Categories with existing food items cannot be deleted.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
