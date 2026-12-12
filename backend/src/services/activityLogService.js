import { EmployeeActivityLog } from '../models/EmployeeActivityLog.js';

/**
 * Records a non-sensitive operational activity event without interrupting main workflows.
 */
export async function recordActivity({
  restaurantId,
  actor = null,
  targetEmployeeId = null,
  action,
  entityType = 'employee',
  entityId = null,
  summary,
  metadata = {},
}) {
  if (!restaurantId || !action || !summary) return null;
  try {
    return await EmployeeActivityLog.create({
      restaurantId,
      actorId: actor?._id || null,
      actorName: actor?.fullName || 'System',
      actorRole: actor?.role || 'system',
      targetEmployeeId: targetEmployeeId || null,
      action,
      entityType,
      entityId: entityId || null,
      summary: String(summary).slice(0, 300),
      metadata,
    });
  } catch {
    return null;
  }
}
