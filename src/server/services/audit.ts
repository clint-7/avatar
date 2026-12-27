import { randomUUID } from "node:crypto";
import type { SqlExecutor } from "../db/types";
import { nowIso } from "../db/types";

export interface AuditActor {
  id: string;
  username: string;
  role: string;
}

export interface AuditInput {
  actor?: AuditActor | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
  at?: string;
}

/** Append-only audit trail for privileged and security-relevant actions. */
export async function logAudit(tx: SqlExecutor, input: AuditInput): Promise<void> {
  await tx.run(
    `INSERT INTO audit_logs (id, actor_id, actor_username, actor_role, action, target_type, target_id, metadata, ip, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      randomUUID(),
      input.actor?.id ?? null,
      input.actor?.username ?? null,
      input.actor?.role ?? null,
      input.action,
      input.targetType ?? null,
      input.targetId ?? null,
      JSON.stringify(input.metadata ?? {}),
      input.ip ?? null,
      input.userAgent ? input.userAgent.slice(0, 300) : null,
      input.at ?? nowIso(),
    ],
  );
}
