import { useEffect, useState } from 'react';
import { Mail, Phone, Shield, User } from 'lucide-react';
import { ROLE_LABELS, getAssignableRoles } from '../../utils/roles';
import { extractApiError, extractFieldErrors } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';

export function UserFormModal({
  isOpen,
  onClose,
  onSubmit,
  actorRole,
  editingUser = null,
}) {
  const isEdit = Boolean(editingUser);
  const assignableRoles = getAssignableRoles(actorRole);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    role: assignableRoles[0] || 'waiter',
    status: 'active',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setFormError('');

    if (editingUser) {
      setForm({
        fullName: editingUser.fullName || '',
        email: editingUser.email || '',
        phone: editingUser.phone || '',
        password: '',
        role: editingUser.role || assignableRoles[0] || 'waiter',
        status: editingUser.status || 'active',
      });
    } else {
      setForm({
        fullName: '',
        email: '',
        phone: '',
        password: '',
        role: assignableRoles[0] || 'waiter',
        status: 'active',
      });
    }
  }, [isOpen, editingUser, actorRole]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (formError) setFormError('');
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      nextErrors.fullName = 'Full name must be at least 2 characters.';
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!/^[+]?[\d\s\-()]{7,20}$/.test(form.phone.trim())) {
      nextErrors.phone = 'Please enter a valid phone number.';
    }
    if (!isEdit && form.password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }
    if (isEdit && form.password && form.password.length < 8) {
      nextErrors.password = 'New password must be at least 8 characters.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setFormError('');

    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        role: form.role,
        status: form.status,
      };
      if (form.password) {
        payload.password = form.password;
      }

      await onSubmit(payload);
      onClose();
    } catch (err) {
      setErrors(extractFieldErrors(err));
      setFormError(extractApiError(err, 'Failed to save user account.'));
    } finally {
      setSubmitting(false);
    }
  };

  const roleOptions = assignableRoles.map((roleKey) => ({
    value: roleKey,
    label: ROLE_LABELS[roleKey] || roleKey,
  }));

  // Ensure current role stays visible if editing an account whose role isn't in assignable list
  if (isEdit && editingUser?.role && !assignableRoles.includes(editingUser.role)) {
    roleOptions.unshift({
      value: editingUser.role,
      label: ROLE_LABELS[editingUser.role] || editingUser.role,
    });
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit Staff Member' : 'Add New Staff Member'}
      description={
        isEdit
          ? 'Update profile details, assigned role, or account status.'
          : 'Create a staff login scoped to your restaurant.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {formError}
          </div>
        )}

        <Input
          label="Full Name"
          name="fullName"
          icon={User}
          placeholder="e.g. Rohan Verma"
          value={form.fullName}
          onChange={handleChange}
          error={errors.fullName}
          required
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Email Address"
            name="email"
            type="email"
            icon={Mail}
            placeholder="rohan@restaurant.com"
            value={form.email}
            onChange={handleChange}
            error={errors.email}
            required
          />

          <Input
            label="Phone Number"
            name="phone"
            icon={Phone}
            placeholder="+91 98765 43210"
            value={form.phone}
            onChange={handleChange}
            error={errors.phone}
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Assigned Role"
            name="role"
            value={form.role}
            onChange={handleChange}
            options={roleOptions}
            error={errors.role}
            required
          />

          <Select
            label="Account Status"
            name="status"
            value={form.status}
            onChange={handleChange}
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
            error={errors.status}
          />
        </div>

        <Input
          label={isEdit ? 'Reset Password (optional)' : 'Initial Password'}
          name="password"
          type="password"
          placeholder={isEdit ? 'Leave blank to keep existing password' : 'Minimum 8 characters'}
          value={form.password}
          onChange={handleChange}
          error={errors.password}
          required={!isEdit}
        />

        <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
          <Shield className="h-4 w-4 shrink-0 text-indigo-500" />
          <span>Passwords are encrypted with bcrypt and never stored in plain text.</span>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            {isEdit ? 'Save Changes' : 'Create Staff Account'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
