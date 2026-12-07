import {
  ALL_ROLES,
  PERMISSIONS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  ROLE_RANK,
  getAssignableRoles,
} from '../config/roles.js';
import { sendSuccess } from '../utils/response.js';

export function getRolesMatrix(req, res) {
  const roles = ALL_ROLES.map((key) => ({
    key,
    label: ROLE_LABELS[key],
    description: ROLE_DESCRIPTIONS[key],
    rank: ROLE_RANK[key],
    permissions: ROLE_PERMISSIONS[key] || [],
  }));

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Roles and permissions retrieved successfully.',
    data: {
      roles,
      permissions: Object.values(PERMISSIONS),
      assignableRoles: getAssignableRoles(req.user.role),
    },
  });
}
