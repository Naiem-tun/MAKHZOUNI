import { AuditAction, AuditEntityType } from '../types';

export const logAudit = async (
  _action: AuditAction,
  _entityType: AuditEntityType,
  _entityId?: string | null,
  _entityName?: string | null,
  _details?: string | null
) => {
  // Activity log page was removed; no background Firestore writes are performed.
};
