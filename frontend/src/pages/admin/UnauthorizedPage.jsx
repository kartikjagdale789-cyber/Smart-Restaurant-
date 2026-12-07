import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../../components/ui/Button';

export function UnauthorizedPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <ShieldAlert className="h-7 w-7" />
      </div>
      <h1 className="font-display text-2xl font-bold text-slate-900">Access Restricted</h1>
      <p className="mt-2 max-w-md text-sm text-slate-500">
        Your current role does not have permission to view this section. Contact your Restaurant
        Owner or Administrator if you need access.
      </p>
      <div className="mt-6">
        <Link to="/admin/overview">
          <Button>Return to Overview</Button>
        </Link>
      </div>
    </div>
  );
}
