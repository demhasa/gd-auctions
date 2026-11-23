import "server-only";
import { db, type DbOrTx } from "@/lib/db";
import { auditLogs } from "@/lib/db/schema";

export type AuditEntry = {
  actorUserId?: string | null;
  actorCompanyId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
};

/** Append-only audit trail (a DB trigger rejects UPDATE/DELETE). */
export async function audit(entry: AuditEntry, tx: DbOrTx = db): Promise<void> {
  await tx.insert(auditLogs).values({
    actorUserId: entry.actorUserId ?? null,
    actorCompanyId: entry.actorCompanyId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    metadata: entry.metadata ?? {},
    ip: entry.ip ?? null,
  });
}
