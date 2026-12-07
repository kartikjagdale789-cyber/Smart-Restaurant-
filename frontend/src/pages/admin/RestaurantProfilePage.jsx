import { useEffect, useState } from 'react';
import { Building2, Globe, Hash, Mail, MapPin, Phone } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { restaurantService } from '../../services/restaurantService';
import { extractApiError, extractFieldErrors, formatDate } from '../../utils/formatters';
import { PERMISSIONS, hasUserPermission } from '../../utils/roles';

const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR — Indian Rupee (₹)' },
  { value: 'USD', label: 'USD — US Dollar ($)' },
  { value: 'EUR', label: 'EUR — Euro (€)' },
  { value: 'GBP', label: 'GBP — British Pound (£)' },
  { value: 'AED', label: 'AED — UAE Dirham' },
  { value: 'CAD', label: 'CAD — Canadian Dollar' },
  { value: 'AUD', label: 'AUD — Australian Dollar' },
  { value: 'SGD', label: 'SGD — Singapore Dollar' },
];

const INITIAL_FORM = {
  name: '',
  logo: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  country: 'India',
  gstNumber: '',
  currency: 'INR',
  status: 'active',
};

export function RestaurantProfilePage() {
  const { user, setRestaurant, refreshProfile } = useAuth();
  const toast = useToast();

  const canEdit =
    hasUserPermission(user, PERMISSIONS.UPDATE_RESTAURANT) ||
    hasUserPermission(user, PERMISSIONS.CREATE_RESTAURANT);

  const [existingRestaurant, setExistingRestaurant] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const data = await restaurantService.getMyRestaurant();
        if (!active) return;
        setExistingRestaurant(data);
        setRestaurant(data);
        if (data) {
          setForm({
            name: data.name || '',
            logo: data.logo || '',
            email: data.email || '',
            phone: data.phone || '',
            address: data.address || '',
            city: data.city || '',
            state: data.state || '',
            country: data.country || 'India',
            gstNumber: data.gstNumber || '',
            currency: data.currency || 'INR',
            status: data.status || 'active',
          });
        } else if (user) {
          setForm((prev) => ({
            ...prev,
            email: user.email || '',
            phone: user.phone || '',
          }));
        }
      } catch (err) {
        if (active) setFormError(extractApiError(err, 'Failed to load restaurant profile.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user, setRestaurant]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    if (formError) setFormError('');
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim() || form.name.trim().length < 2) {
      next.name = 'Restaurant name must be at least 2 characters.';
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      next.email = 'Please enter a valid restaurant email.';
    }
    if (!/^[+]?[\d\s\-()]{7,20}$/.test(form.phone.trim())) {
      next.phone = 'Please enter a valid phone number.';
    }
    if (!form.address.trim() || form.address.trim().length < 3) {
      next.address = 'Street address is required.';
    }
    if (!form.city.trim()) next.city = 'City is required.';
    if (!form.state.trim()) next.state = 'State is required.';
    if (!form.country.trim()) next.country = 'Country is required.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canEdit || !validate()) return;

    setSaving(true);
    setFormError('');

    try {
      const payload = {
        name: form.name.trim(),
        logo: form.logo.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        country: form.country.trim(),
        gstNumber: form.gstNumber.trim().toUpperCase(),
        currency: form.currency,
      };

      if (existingRestaurant && user?.role === 'super_admin') {
        payload.status = form.status;
      } else if (existingRestaurant && ['active', 'inactive'].includes(form.status)) {
        payload.status = form.status;
      }

      const saved = existingRestaurant
        ? await restaurantService.updateRestaurant(existingRestaurant._id, payload)
        : await restaurantService.createRestaurant(payload);

      setExistingRestaurant(saved);
      setRestaurant(saved);
      await refreshProfile();
      toast.success(
        existingRestaurant
          ? 'Restaurant profile updated successfully.'
          : 'Restaurant profile created and linked to your account.',
        'Saved'
      );
    } catch (err) {
      setErrors(extractFieldErrors(err));
      setFormError(extractApiError(err, 'Unable to save restaurant profile.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <PageLoader label="Loading restaurant profile..." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Restaurant Profile
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {existingRestaurant
              ? 'Manage your restaurant identity, contact details, tax registration, and currency.'
              : 'Set up your restaurant workspace to unlock staff management and future modules.'}
          </p>
        </div>
        {existingRestaurant && (
          <div className="flex items-center gap-2">
            <Badge variant={existingRestaurant.status === 'active' ? 'emerald' : 'amber'}>
              {existingRestaurant.status}
            </Badge>
            <Badge variant="slate">ID: {existingRestaurant._id.slice(-8)}</Badge>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Identity Summary Card */}
        <Card className="lg:col-span-1">
          <CardHeader title="Workspace Identity" />
          <CardBody className="space-y-5">
            <div className="flex items-center gap-4">
              {form.logo ? (
                <img
                  src={form.logo}
                  alt={form.name || 'Restaurant logo'}
                  className="h-16 w-16 rounded-2xl border border-slate-200 object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <Building2 className="h-8 w-8" />
                </div>
              )}
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-slate-900">
                  {form.name || 'Unnamed Restaurant'}
                </h3>
                <p className="text-xs text-slate-500">
                  {form.city ? `${form.city}, ${form.country}` : 'Location not set'}
                </p>
              </div>
            </div>

            <dl className="space-y-3 border-t border-slate-100 pt-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Restaurant ID</dt>
                <dd className="font-mono text-xs text-slate-700">
                  {existingRestaurant?._id || 'Pending creation'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Owner</dt>
                <dd className="font-medium text-slate-900">
                  {existingRestaurant?.owner?.fullName || user?.fullName}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Currency</dt>
                <dd className="font-medium text-slate-900">{form.currency}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Created Date</dt>
                <dd className="text-slate-700">{formatDate(existingRestaurant?.createdAt)}</dd>
              </div>
            </dl>
          </CardBody>
        </Card>

        {/* Right Profile Form */}
        <Card className="lg:col-span-2">
          <CardHeader
            title={existingRestaurant ? 'Business & Location Details' : 'Create Restaurant'}
            description={
              canEdit
                ? 'All fields are validated and stored securely with multi-restaurant isolation.'
                : 'Read-only view. Only Restaurant Owners can modify restaurant profile details.'
            }
          />
          <CardBody>
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Restaurant Name"
                  name="name"
                  icon={Building2}
                  placeholder="e.g. Spice Garden Bistro"
                  value={form.name}
                  onChange={handleChange}
                  error={errors.name}
                  disabled={!canEdit}
                  required
                />
                <Input
                  label="Logo URL (optional)"
                  name="logo"
                  icon={Globe}
                  placeholder="https://example.com/logo.png"
                  value={form.logo}
                  onChange={handleChange}
                  error={errors.logo}
                  disabled={!canEdit}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Business Email"
                  name="email"
                  type="email"
                  icon={Mail}
                  placeholder="contact@restaurant.com"
                  value={form.email}
                  onChange={handleChange}
                  error={errors.email}
                  disabled={!canEdit}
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
                  disabled={!canEdit}
                  required
                />
              </div>

              <Input
                label="Street Address"
                name="address"
                icon={MapPin}
                placeholder="42 MG Road, Indiranagar"
                value={form.address}
                onChange={handleChange}
                error={errors.address}
                disabled={!canEdit}
                required
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="City"
                  name="city"
                  placeholder="Bengaluru"
                  value={form.city}
                  onChange={handleChange}
                  error={errors.city}
                  disabled={!canEdit}
                  required
                />
                <Input
                  label="State"
                  name="state"
                  placeholder="Karnataka"
                  value={form.state}
                  onChange={handleChange}
                  error={errors.state}
                  disabled={!canEdit}
                  required
                />
                <Input
                  label="Country"
                  name="country"
                  placeholder="India"
                  value={form.country}
                  onChange={handleChange}
                  error={errors.country}
                  disabled={!canEdit}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="GST Number (optional)"
                  name="gstNumber"
                  icon={Hash}
                  placeholder="29ABCDE1234F1Z5"
                  value={form.gstNumber}
                  onChange={handleChange}
                  error={errors.gstNumber}
                  disabled={!canEdit}
                />
                <Select
                  label="Currency"
                  name="currency"
                  value={form.currency}
                  onChange={handleChange}
                  options={CURRENCY_OPTIONS}
                  error={errors.currency}
                  disabled={!canEdit}
                />
                {existingRestaurant && (
                  <Select
                    label="Restaurant Status"
                    name="status"
                    value={form.status}
                    onChange={handleChange}
                    options={[
                      { value: 'active', label: 'Active' },
                      { value: 'inactive', label: 'Inactive' },
                    ]}
                    disabled={!canEdit}
                  />
                )}
              </div>

              {canEdit && (
                <div className="flex justify-end border-t border-slate-100 pt-4">
                  <Button type="submit" loading={saving}>
                    {existingRestaurant ? 'Save Restaurant Changes' : 'Create Restaurant'}
                  </Button>
                </div>
              )}
            </form>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
