import { hasPermission } from '../config/roles.js';
import { AppError } from '../utils/AppError.js';

/**
 * Restricts route access to users matching one of the allowed roles.
 */
export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to access this resource.', 403));
    }
    return next();
  };
}

/**
 * Restricts route access to users whose role grants all specified permissions.
 */
export function requirePermissions(...requiredPermissions) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    const granted = requiredPermissions.every((perm) => hasPermission(req.user.role, perm));
    if (!granted) {
      return next(new AppError('Insufficient role permissions for this action.', 403));
    }

    return next();
  };
}
