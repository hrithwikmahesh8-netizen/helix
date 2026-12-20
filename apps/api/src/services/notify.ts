import { query } from "../db/pool.js";

export async function notify(
  userId: any,
  title: string,
  message: string,
  type = "info",
  link: string | null = null,
  q: any = query,
) {
  await q("INSERT INTO notifications (user_id, title, message, type, link) VALUES (?,?,?,?,?)", [
    userId,
    title.slice(0, 160),
    message.slice(0, 500),
    type,
    link,
  ]);
}
export async function notifyMany(
  userIds: any[],
  title: string,
  message: string,
  type = "info",
  link: string | null = null,
  q: any = query,
) {
  for (const id of userIds) await notify(id, title, message, type, link, q);
}
