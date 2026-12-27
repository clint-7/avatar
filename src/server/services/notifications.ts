import { randomUUID } from "node:crypto";
import type { Notification } from "@/lib/types";
import { getDb, withTransaction } from "../db";
import type { SqlExecutor } from "../db/types";
import { nowIso } from "../db/types";
import { mapNotification } from "../mappers";

export interface NotificationInput {
  userId: string;
  type: string;
  title: string;
  body?: string;
  link?: string | null;
  actorId?: string | null;
  at?: string;
}

export async function createNotification(tx: SqlExecutor, input: NotificationInput): Promise<void> {
  await tx.run(
    `INSERT INTO notifications (id, user_id, type, title, body, link, actor_id, read_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    [
      randomUUID(),
      input.userId,
      input.type,
      input.title,
      input.body ?? "",
      input.link ?? null,
      input.actorId ?? null,
      input.at ?? nowIso(),
    ],
  );
}

const NOTIFICATION_SELECT = `
  SELECT n.*, p.username AS actor_username, p.avatar_url AS actor_avatar_url
  FROM notifications n
  LEFT JOIN profiles p ON p.id = n.actor_id
`;

export async function listNotifications(
  userId: string,
  opts: { limit?: number; unreadOnly?: boolean } = {},
): Promise<{ items: Notification[]; unread: number }> {
  const db = await getDb();
  const limit = Math.min(100, Math.max(1, opts.limit ?? 40));
  const rows = await db.all(
    `${NOTIFICATION_SELECT} WHERE n.user_id = ? ${opts.unreadOnly ? "AND n.read_at IS NULL" : ""} ORDER BY n.created_at DESC LIMIT ?`,
    [userId, limit],
  );
  const unread = await unreadCount(userId);
  return { items: rows.map(mapNotification), unread };
}

export async function unreadCount(userId: string, tx?: SqlExecutor): Promise<number> {
  const exec = tx ?? (await getDb());
  const row = await exec.get<{ c: number }>(
    "SELECT CAST(COUNT(*) AS INTEGER) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL",
    [userId],
  );
  return Number(row?.c ?? 0);
}

export async function markNotificationsRead(userId: string, ids?: string[]): Promise<number> {
  return withTransaction(async (tx) => {
    const now = nowIso();
    if (ids && ids.length) {
      const unique = [...new Set(ids)].slice(0, 200);
      const placeholders = unique.map(() => "?").join(",");
      const result = await tx.run(
        `UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND id IN (${placeholders})`,
        [now, userId, ...unique],
      );
      return result.changes;
    }
    const result = await tx.run("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL", [
      now,
      userId,
    ]);
    return result.changes;
  });
}
