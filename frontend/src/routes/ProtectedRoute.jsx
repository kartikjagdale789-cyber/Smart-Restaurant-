import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { PageLoader } from '../components/ui/Spinner';
import { useAuth } from '../hooks/useAuth';
import { UnauthorizedPage } from '../pages/admin/UnauthorizedPage';
import { hasUserPermission } from '../utils/roles';

export function ProtectedRoute({ requiredPermission = null }) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <PageLoader label="Verifying session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredPermission && !hasUserPermission(user, requiredPermission)) {
    return <UnauthorizedPage />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <PageLoader label="Loading RestaurantOS..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/admin/overview" replace />;
  }

  return <Outlet />;
}
