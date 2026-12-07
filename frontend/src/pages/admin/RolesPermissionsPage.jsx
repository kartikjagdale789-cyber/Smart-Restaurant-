import { useEffect, useState } from 'react';
import { Check, Lock, Shield } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { PageLoader } from '../../components/ui/Spinner';
import { useAuth } from '../../hooks/useAuth';
import { roleService } from '../../services/roleService';
import { extractApiError } from '../../utils/formatters';
import { PERMISSION_LABELS, ROLE_BADGE_VARIANTS } from '../../utils/roles';

export function RolesPermissionsPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await roleService.getRolesMatrix();
        if (active) setData(res);
      } catch (err) {
        if (active) setError(extractApiError(err, 'Failed to load roles matrix.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <PageLoader label="Loading RBAC matrix..." />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Roles &amp; Permissions
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Authoritative role hierarchy and access matrix enforced across RestaurantOS APIs and UI.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Role Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.roles?.map((role) => {
          const isCurrent = user?.role === role.key;
          return (
            <Card key={role.key} className={isCurrent ? 'ring-2 ring-indigo-500/40' : ''}>
              <CardBody className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={ROLE_BADGE_VARIANTS[role.key] || 'slate'}>
                    <Shield className="h-3 w-3" />
                    {role.label}
                  </Badge>
                  <span className="text-xs font-medium text-slate-400">
                    Rank {role.rank}
                    {isCurrent && ' · Your Role'}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-600">{role.description}</p>
                <div className="border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">{role.permissions.length}</span>{' '}
                  granted permissions
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>

      {/* Permission Matrix Table */}
      <Card>
        <CardHeader
          title="Permission Matrix"
          description="Server-side middleware validates every endpoint against this capability matrix."
        />
        <CardBody className="overflow-x-auto p-0">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="px-6 py-3.5">Capability</th>
                {data?.roles?.map((role) => (
                  <th key={role.key} className="px-3 py-3.5 text-center whitespace-nowrap">
                    {role.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.permissions?.map((perm) => (
                <tr key={perm} className="hover:bg-slate-50/60">
                  <td className="px-6 py-3 font-medium text-slate-800 whitespace-nowrap">
                    {PERMISSION_LABELS[perm] || perm}
                  </td>
                  {data.roles.map((role) => {
                    const granted = role.permissions.includes(perm);
                    return (
                      <td key={`${role.key}-${perm}`} className="px-3 py-3 text-center">
                        {granted ? (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                            <Lock className="h-3 w-3" />
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
